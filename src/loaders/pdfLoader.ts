import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { Document } from "@langchain/core/documents";
import * as path from "path";

/**
 * Loads a PDF file and returns an array of LangChain Documents.
 *
 * Each page of the PDF becomes a separate Document with metadata:
 *   - source: absolute file path
 *   - filename: basename of the file
 *   - page: 1-based page number
 *
 * @param filePath - Absolute or relative path to the PDF file
 * @returns Array of Documents, one per PDF page
 */
export async function loadPDF(filePath: string): Promise<Document[]> {
  const absolutePath = path.resolve(filePath);
  const filename = path.basename(absolutePath);

  console.log(`[PDFLoader] Loading: ${filename}`);

  const loader = new PDFLoader(absolutePath, {
    // Split by page — each page becomes its own Document
    splitPages: true,
  });

  const docs = await loader.load();

  // Normalise and enrich metadata for every page document
  return docs.map((doc, index) => ({
    ...doc,
    metadata: {
      ...doc.metadata,
      source: absolutePath,
      filename,
      // PDFLoader sets loc.pageNumber (1-based); fall back to index+1
      page: (doc.metadata?.loc?.pageNumber as number) ?? index + 1,
    },
  }));
}
