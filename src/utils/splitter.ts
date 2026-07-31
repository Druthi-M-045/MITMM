import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import { v4 as uuidv4 } from "uuid";

/**
 * Configuration for the text splitter.
 * Adjust chunkSize and chunkOverlap based on your use-case and context window.
 */
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;

/**
 * Shared RecursiveCharacterTextSplitter instance.
 *
 * Recursively splits text using a hierarchy of separators:
 *   paragraph -> sentence -> word -> character
 * This preserves semantic boundaries as much as possible.
 */
export const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
  // Default separators (paragraph, newline, sentence, word, char)
  separators: ["\n\n", "\n", ". ", " ", ""],
});

/**
 * Splits an array of Documents into smaller chunks and enriches metadata.
 *
 * Each chunk receives:
 *   - source     : original file path (inherited)
 *   - filename   : basename (inherited)
 *   - page       : source page number (inherited)
 *   - chunkId    : globally unique identifier for the chunk (UUID v4)
 *   - chunkIndex : 0-based index within the parent document's chunks
 *
 * @param docs - Raw Documents from a loader (PDF or text)
 * @returns Enriched chunk Documents ready for embedding
 */
export async function splitDocuments(docs: Document[]): Promise<Document[]> {
  const chunks = await textSplitter.splitDocuments(docs);

  // Assign a unique chunkId and a sequential chunkIndex to every chunk
  return chunks.map((chunk, index) => ({
    ...chunk,
    metadata: {
      ...chunk.metadata,
      chunkId: uuidv4(),
      chunkIndex: index,
    },
  }));
}
