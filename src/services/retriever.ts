import { PineconeStore } from "@langchain/pinecone";
import { VectorStoreRetriever } from "@langchain/core/vectorstores";
import { Document } from "@langchain/core/documents";
import { embeddings } from "../config/embeddings";
import { getPineconeIndex } from "../config/pinecone";

/**
 * Options for building the retriever.
 */
export interface RetrieverOptions {
  /** Number of top documents to retrieve (default: 5) */
  k?: number;
  /** Pinecone metadata filter object (optional) */
  filter?: Record<string, unknown>;
}

/**
 * Initialises a PineconeStore and returns a configured retriever.
 *
 * The retriever performs a similarity search against your Pinecone index
 * and optionally applies metadata filters (e.g., filter by filename or page).
 *
 * @param options - Retriever configuration options
 * @returns A LangChain VectorStoreRetriever
 */
export async function buildRetriever(
  options: RetrieverOptions = {}
): Promise<VectorStoreRetriever<PineconeStore>> {
  const { k = 5, filter } = options;

  const pineconeIndex = getPineconeIndex();

  // Connect to the existing Pinecone index (no documents ingested here)
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    // If a filter is provided, pass it through as Pinecone metadata filter
    ...(filter && { filter }),
  });

  return vectorStore.asRetriever({
    k,
    // Return all relevant metadata alongside vector results
    searchType: "similarity",
  });
}

/**
 * Convenience function: perform a one-off similarity search
 * without constructing a full chain.
 *
 * @param query - The search query string
 * @param options - Retriever configuration options
 * @returns Retrieved Document chunks
 */
export async function similaritySearch(
  query: string,
  options: RetrieverOptions = {}
): Promise<Document[]> {
  const retriever = await buildRetriever(options);
  return retriever.invoke(query);
}
