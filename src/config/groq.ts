import { ChatGroq } from "@langchain/groq";
import { env } from "./env";

/**
 * Groq LLM client using the llama-3.3-70b-versatile model.
 *
 * temperature=0 ensures deterministic, factual responses —
 * ideal for RAG pipelines where accuracy over creativity is preferred.
 */
export const groqLLM = new ChatGroq({
  apiKey: env.GROQ_API_KEY,
  model: "llama-3.3-70b-versatile",
  temperature: 0,
  // Max tokens to generate per response
  maxTokens: 1024,
  // Stop sequences (none needed for RAG)
  stop: null,
});
