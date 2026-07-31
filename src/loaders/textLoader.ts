import { TextLoader } from "langchain/document_loaders/fs/text";
import { Document } from "@langchain/core/documents";
import * as path from "path";

/**
 * Loads a plain-text (.txt) file and returns a LangChain Document array.
 *
 * Metadata attached to each document:
 *   - source: absolute file path
 *   - filename: basename of the file
 *   - page: 1 (text files are treated as a single page)
 *
 * @param filePath - Absolute or relative path to the .txt file
 * @returns Array containing a single Document for the entire file
 */
export async function loadText(filePath: string): Promise<Document[]> {
  const absolutePath = path.resolve(filePath);
  const filename = path.basename(absolutePath);

  console.log(`[TextLoader] Loading: ${filename}`);

  const loader = new TextLoader(absolutePath);
  const docs = await loader.load();

  // Enrich metadata to be consistent with PDFLoader output
  return docs.map((doc) => ({
    ...doc,
    metadata: {
      ...doc.metadata,
      source: absolutePath,
      filename,
      page: 1,
    },
  }));
}
