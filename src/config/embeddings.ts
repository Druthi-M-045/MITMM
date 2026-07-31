import { OpenAIEmbeddings } from "@langchain/openai";
import { env } from "./env";

/**
 * OpenAI text-embedding-3-small embeddings.
 *
 * Produces 1536-dimensional vectors.
 * Ensure your Pinecone index is configured with the same dimensionality.
 */
export const embeddings = new OpenAIEmbeddings({
  openAIApiKey: env.OPENAI_API_KEY,
  modelName: "text-embedding-3-small",
  // Batch size for embedding generation (default 512 is fine for most cases)
  batchSize: 512,
  // Strip newlines for cleaner embedding input
  stripNewLines: true,
});
