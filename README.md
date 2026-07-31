# RAG API — TypeScript + LangChain + Pinecone + Groq + OpenAI

A production-ready **Retrieval-Augmented Generation (RAG)** REST API built with TypeScript and modern LangChain best practices.

## Tech Stack

| Layer | Technology |
|---|---|
| Language | TypeScript 5.x |
| Runtime | Node.js 20+ |
| Framework | Express 4 |
| LangChain | @langchain/core, @langchain/openai, @langchain/groq, @langchain/pinecone |
| Vector DB | Pinecone (via @pinecone-database/pinecone) |
| Embeddings | OpenAI text-embedding-3-small (1536 dims) |
| LLM | Groq llama-3.3-70b-versatile |
| Validation | Zod |
| Logging | Morgan |

---

## Prerequisites

- Node.js >= 20
- An [OpenAI API key](https://platform.openai.com/api-keys)
- A [Groq API key](https://console.groq.com/keys)
- A [Pinecone](https://app.pinecone.io/) account with an index configured:
  - **Dimensions**: 1536
  - **Metric**: cosine

---

## Installation

```bash
# 1. Clone the repo
git clone <your-repo-url>
cd rag

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env
# Edit .env with your API keys
```

### .env

```env
OPENAI_API_KEY=sk-...
GROQ_API_KEY=gsk_...
PINECONE_API_KEY=pcsk_...
PINECONE_INDEX_NAME=rag-index
PORT=3000
```

---

## Running the Server

```bash
# Development mode (ts-node with live reload)
npm run dev:watch

# Development mode (single run)
npm run dev

# Production build
npm run build
npm start
```

---

## API Reference

### GET /health

Health check.

```bash
curl http://localhost:3000/health
```

**Response:**
```json
{ "status": "ok", "timestamp": "2026-01-01T00:00:00.000Z", "service": "rag-api" }
```

---

### POST /ingest

Load, split, embed, and store documents from a directory into Pinecone.

```bash
curl -X POST http://localhost:3000/ingest \
  -H "Content-Type: application/json" \
  -d '{"directory": "./documents"}'
```

**Response:**
```json
{
  "message": "Ingestion completed successfully.",
  "filesProcessed": 2,
  "chunksIngested": 42,
  "fileDetails": [
    { "filename": "guide.pdf", "chunks": 35, "status": "success" },
    { "filename": "notes.txt", "chunks": 7,  "status": "success" }
  ]
}
```

---

### POST /chat

Ask a question. The RAG pipeline retrieves relevant chunks and generates a grounded answer.

```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"question": "What is LangChain?"}'
```

**Response:**
```json
{
  "answer": "LangChain is a framework for building applications powered by large language models...",
  "sources": [
    { "file": "sample.txt", "page": 1 }
  ]
}
```

**With metadata filtering:**
```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "question": "What is Pinecone?",
    "k": 3,
    "filter": { "filename": "sample.txt" }
  }'
```

**When answer not found:**
```json
{
  "answer": "I couldn't find that information in the provided documents.",
  "sources": []
}
```

---

## Project Structure

```text
src/
  config/
    env.ts          # Zod-validated env vars (fails fast at startup)
    pinecone.ts     # Pinecone SDK client singleton
    embeddings.ts   # OpenAI text-embedding-3-small
    groq.ts         # Groq ChatGroq LLM (llama-3.3-70b-versatile)
  loaders/
    pdfLoader.ts    # PDF loading with per-page metadata
    textLoader.ts   # TXT loading
  utils/
    splitter.ts     # RecursiveCharacterTextSplitter + UUID chunkId enrichment
  services/
    ingest.ts       # Directory scanning -> chunk -> embed -> upsert to Pinecone
    retriever.ts    # PineconeStore retriever with optional metadata filtering
    rag.ts          # LCEL RAG chain (retriever -> prompt -> Groq -> parse)
  routes/
    chat.ts         # Express routes: POST /ingest, POST /chat
  index.ts          # Express server, middleware, error handling, graceful shutdown
documents/
  sample.txt        # Sample document for testing
.env.example        # Environment variable template
package.json
tsconfig.json
README.md
```

---

## Chunk Metadata

Every stored vector includes the following metadata:

| Field | Description |
|---|---|
| `source` | Absolute file path |
| `filename` | File basename (e.g., `guide.pdf`) |
| `page` | Source page number (1-based) |
| `chunkId` | UUID v4 — used as Pinecone vector ID |
| `chunkIndex` | 0-based index within the ingestion batch |

---

## Architecture

```
User Question
      |
      v
  POST /chat
      |
      v
 buildRetriever()  <-- PineconeStore (similarity search, top-k=5)
      |
      v
 Retrieved Chunks (with metadata)
      |
      v
 formatDocumentsAsContext()
      |
      v
 ChatPromptTemplate (system: context, human: question)
      |
      v
 ChatGroq (llama-3.3-70b-versatile, temperature=0)
      |
      v
 StringOutputParser
      |
      v
 extractUniqueSources()
      |
      v
 { answer, sources }
```

---

## TypeScript Compile Check

```bash
npm run type-check
```

---

## Design Principles

- **SOLID**: Each module has a single, well-defined responsibility.
- **Fail Fast**: Zod validates all env vars at server startup.
- **Idempotent Ingestion**: UUID `chunkId` used as Pinecone vector ID allows safe re-ingestion.
- **No Deprecated APIs**: Uses current `@langchain/core` LCEL patterns throughout.
- **Strict Grounding**: The LLM prompt prohibits hallucination outside retrieved context.
- **Source Citations**: Every answer includes deduplicated `file` + `page` citations.
