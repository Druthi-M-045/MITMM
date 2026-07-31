import { Pinecone } from "@pinecone-database/pinecone";
import { env } from "./env";

/**
 * Singleton Pinecone client instance.
 * Initialised with the API key from environment variables.
 */
let _pineconeClient: Pinecone | null = null;

export function getPineconeClient(): Pinecone {
  if (!_pineconeClient) {
    _pineconeClient = new Pinecone({
      apiKey: env.PINECONE_API_KEY,
    });
  }
  return _pineconeClient;
}

/**
 * Returns a reference to the configured Pinecone index.
 * The index must already exist in your Pinecone project with:
 *   - 1536 dimensions (matching text-embedding-3-small)
 *   - cosine similarity metric
 */
export function getPineconeIndex() {
  const client = getPineconeClient();
  return client.index(env.PINECONE_INDEX_NAME);
}
