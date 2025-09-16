import { Ollama, OllamaEmbeddings } from "@langchain/ollama";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import path from "path";
import { fileURLToPath } from 'url';
import { CharacterTextSplitter } from "@langchain/textsplitters";
import { MemoryVectorStore } from "langchain/vectorstores/memory";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { createStuffDocumentsChain } from "langchain/chains/combine_documents";
import { createRetrievalChain } from "langchain/chains/retrieval";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class RCAChatbot {

    constructor ({ model, resourceFile, chunkSize, chunkOverlap, searchType = "similarity",k }){
        this.model = model;
        this.resourceFile = resourceFile;
        this.chunkSize = chunkSize;
        this.chunkOverlap = chunkOverlap;
        this.k = k;
        this.searchType = searchType;
    }

    async init() {
        await this.initializeModel();
        await this.loadResources();
        await this.splitResources();
        this.embeddings = new OllamaEmbeddings({ model: "all-minilm:latest"});
        await this.createVectorStore();
        await this.createRetriever();
        await this.createChain();
        await this.queryQuicker();
        return this;
    }

    async initializeModel(){
        console.log("Loading the model...");
        this.llm = new Ollama({ model: this.model });
    }

    async loadResources(){
        console.log("Loading resources...");
        const resourceLoader = new PDFLoader(path.join(__dirname,this.resourceFile));
        this.documents = await resourceLoader.load();
    }


    async splitResources() {
        console.log("splitting documents...");
        const docSplitter = new CharacterTextSplitter({
            separator: " ",
            chunkSize: this.chunkSize,
            chunkOverlap: this.chunkOverlap
        })
        
        this.chunks = await docSplitter.splitDocuments(this.documents);
    }


    async createVectorStore(){
        console.log("initializing temporary vector store...");
        this.db = await MemoryVectorStore.fromDocuments(this.chunks,this.embeddings);
    }

    async createRetriever(){
        console.log("Initializing vectorstore retriever...");

        this.retriever = this.db.asRetriever({
            k:this.k,
            searchType: this.searchType
        })
    }

    async createChain(){
        const prompt = ChatPromptTemplate.fromTemplate(`You are a chatbot about Rwanda coding academy school,
             else you throw out of topic message without ever mentioning about data you are provided.
             Answer the question {input} from this data provided {context} 
             without ever mentioning that there are some data you are provided and finish it
             by asking if anything they need to know about Rwanda coding academy
             keep answer direct,formal and full, answer only what is asked don't add anything
             and if one ask in language not english, throw use english message `);

        const combineDocsChain = await createStuffDocumentsChain({ 
            llm: this.llm,
            prompt: prompt 
        });

        this.chain = await createRetrievalChain({
            combineDocsChain: combineDocsChain,
            retriever: this.retriever
        });
        return this.chain;
    }

    queryQuicker(){
        return this.chain;
    }


}
const resourceFile = "./documents/resources.pdf";

(async () =>{
   const rcaChatbot = await new RCAChatbot({ 
    model: "llama3",
    resourceFile,
    chunkSize: 1000,
    chunkOverlap: 1,
    k: 2
}).init();

const query = rcaChatbot.queryQuicker();   
const relevantAnswer = await query.invoke({ input: "Ese kugira ngo woherezwe kwiga muri Rwanda coding academy bisaba iki?" });
console.log(relevantAnswer.answer);
})();




