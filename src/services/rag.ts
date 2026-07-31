import {
  RunnableSequence,
  RunnablePassthrough,
} from "@langchain/core/runnables";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { Document } from "@langchain/core/documents";
import { groqLLM } from "../config/groq";
import { buildRetriever, RetrieverOptions } from "./retriever";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Message role in chat history */
export type ChatRole = "user" | "assistant" | "system";

/** A single chat message in conversation history */
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** Extended retriever options supporting conversational context */
export interface ConversationalRAGOptions extends RetrieverOptions {
  /** Optional chat history array for multi-turn conversation memory */
  chatHistory?: ChatMessage[];
}

/** A single source citation extracted from retrieved documents */
export interface SourceCitation {
  file: string;
  page: number;
}

/** The final response returned from the RAG chain */
export interface RAGResponse {
  answer: string;
  sources: SourceCitation[];
}

// ---------------------------------------------------------------------------
// Prompt Template
// ---------------------------------------------------------------------------

/**
 * System prompt enforces strict grounding:
 *   1. Answer ONLY from the provided context.
 *   2. Return the fallback phrase if the answer is not in the context.
 *   3. Never hallucinate or use prior knowledge.
 */
const RAG_SYSTEM_PROMPT = `You are a precise document assistant. Your sole task is to answer questions based ONLY on the provided context documents.

Rules:
- Answer ONLY using information present in the context below.
- If the answer cannot be found in the context, respond with EXACTLY: "I couldn't find that information in the provided documents."
- Do NOT use any prior knowledge or information outside the context.
- Be concise, accurate, and cite relevant details from the context.
- Take into consideration the recent Conversation History if helpful to clarify ambiguous terms in the user's latest question.

Context:
{context}

Conversation History:
{chat_history}`;

const ragPrompt = ChatPromptTemplate.fromMessages([
  ["system", RAG_SYSTEM_PROMPT],
  ["human", "{question}"],
]);

// ---------------------------------------------------------------------------
// Helper utilities
// ---------------------------------------------------------------------------

/**
 * Formats chat history into a string for the prompt template.
 */
function formatChatHistory(history: ChatMessage[] = []): string {
  if (!history || history.length === 0) {
    return "None";
  }

  return history
    .map((msg) => `${msg.role.toUpperCase()}: ${msg.content}`)
    .join("\n");
}

/**
 * Formats retrieved Documents into a single context string for the LLM.
 */
function formatDocumentsAsContext(docs: Document[]): string {
  if (docs.length === 0) {
    return "No relevant documents found.";
  }

  return docs
    .map((doc, index) => {
      const filename = (doc.metadata?.filename as string) ?? "unknown";
      const page = (doc.metadata?.page as number) ?? 1;
      return `[Document ${index + 1} | File: ${filename} | Page: ${page}]\n${doc.pageContent}`;
    })
    .join("\n\n---\n\n");
}

/**
 * Deduplicates source citations by filename + page to avoid repeated entries.
 */
function extractUniqueSources(docs: Document[]): SourceCitation[] {
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];

  for (const doc of docs) {
    const file = (doc.metadata?.filename as string) ?? "unknown";
    const page = (doc.metadata?.page as number) ?? 1;
    const key = `${file}:${page}`;

    if (!seen.has(key)) {
      seen.add(key);
      sources.push({ file, page });
    }
  }

  return sources;
}

// ---------------------------------------------------------------------------
// RAG Chain builder
// ---------------------------------------------------------------------------

/**
 * Builds and executes the full LangChain Expression Language (LCEL) RAG pipeline.
 *
 * Pipeline flow:
 *   question + history -> retriever -> format context -> prompt -> Groq LLM -> parse output
 *
 * @param question - The user question
 * @param options  - Retriever settings (k, filter, chatHistory)
 * @returns RAGResponse with answer text and deduplicated source citations
 */
export async function askRAG(
  question: string,
  options: ConversationalRAGOptions = {}
): Promise<RAGResponse> {
  const { chatHistory = [], ...retrieverOpts } = options;

  // 1. Build the retriever (connects to Pinecone)
  const retriever = await buildRetriever(retrieverOpts);

  // 2. Retrieve relevant document chunks
  const retrievedDocs = await retriever.invoke(question);

  // 3. Format documents and history into prompt context
  const context = formatDocumentsAsContext(retrievedDocs);
  const formattedHistory = formatChatHistory(chatHistory);

  // 4. Build the LCEL chain: prompt | LLM | parse
  const chain = RunnableSequence.from([
    RunnablePassthrough.assign({
      context: () => context,
      chat_history: () => formattedHistory,
      question: () => question,
    }),
    ragPrompt,
    groqLLM,
    new StringOutputParser(),
  ]);

  // 5. Invoke the chain
  const answer = await chain.invoke({
    context,
    chat_history: formattedHistory,
    question,
  });

  // 6. Extract deduplicated source citations from retrieved chunks
  const sources = extractUniqueSources(retrievedDocs);

  return {
    answer: answer.trim(),
    // Do not return sources if the fallback phrase was used
    sources: answer.includes("I couldn't find that information") ? [] : sources,
  };
}
