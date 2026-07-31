import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/hf_transformers";

/**
 * Open-source Hugging Face text embeddings running locally in Node.js.
 *
 * Uses Xenova/all-MiniLM-L6-v2 model (384 dimensions).
 * 100% free, fast, and lightweight — requires NO OpenAI API key!
 *
 * IMPORTANT: Ensure your Pinecone index is configured with 384 dimensions and cosine metric.
 */
export const embeddings = new HuggingFaceTransformersEmbeddings({
  model: "Xenova/all-MiniLM-L6-v2",
});
