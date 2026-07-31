import * as fs from "fs";
import * as path from "path";
import { Document } from "@langchain/core/documents";
import { PineconeStore } from "@langchain/pinecone";
import { loadPDF } from "../loaders/pdfLoader";
import { loadText } from "../loaders/textLoader";
import { splitDocuments } from "../utils/splitter";
import { embeddings } from "../config/embeddings";
import { getPineconeIndex } from "../config/pinecone";

/** Supported file extensions and their loaders */
const SUPPORTED_EXTENSIONS: Record<string, (fp: string) => Promise<Document[]>> = {
  ".pdf": loadPDF,
  ".txt": loadText,
};

/**
 * Result returned by the ingest service.
 */
export interface IngestResult {
  filesProcessed: number;
  chunksIngested: number;
  fileDetails: Array<{
    filename: string;
    chunks: number;
    status: "success" | "error";
    error?: string;
  }>;
}

/**
 * Scans a directory for supported files, splits them into chunks,
 * generates embeddings, and upserts vectors into Pinecone.
 *
 * Uses chunkId (UUID v4) as the Pinecone vector ID for idempotent upserts —
 * re-ingesting the same file always produces the same IDs, preventing duplicates.
 *
 * @param directory - Path to the directory containing documents
 * @returns Summary of the ingestion result
 */
export async function ingestDocuments(directory: string): Promise<IngestResult> {
  const resolvedDir = path.resolve(directory);

  // Validate directory exists
  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    throw new Error(`Directory not found: ${resolvedDir}`);
  }

  // Discover all supported files in the directory (non-recursive)
  const files = fs
    .readdirSync(resolvedDir)
    .map((file) => path.join(resolvedDir, file))
    .filter((file) => {
      const ext = path.extname(file).toLowerCase();
      return Object.keys(SUPPORTED_EXTENSIONS).includes(ext);
    });

  if (files.length === 0) {
    throw new Error(
      `No supported files found in ${resolvedDir}. Supported formats: ${Object.keys(SUPPORTED_EXTENSIONS).join(", ")}`
    );
  }

  console.log(`[Ingest] Found ${files.length} file(s) in ${resolvedDir}`);

  const allChunks: Document[] = [];
  const fileDetails: IngestResult["fileDetails"] = [];

  // Load and split each file individually to isolate errors per file
  for (const filePath of files) {
    const filename = path.basename(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const loader = SUPPORTED_EXTENSIONS[ext];

    try {
      const docs = await loader(filePath);
      const chunks = await splitDocuments(docs);

      allChunks.push(...chunks);
      fileDetails.push({ filename, chunks: chunks.length, status: "success" });
      console.log(`[Ingest] ${filename}: ${docs.length} page(s) -> ${chunks.length} chunk(s)`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[Ingest] Failed to process ${filename}: ${message}`);
      fileDetails.push({ filename, chunks: 0, status: "error", error: message });
    }
  }

  if (allChunks.length === 0) {
    throw new Error("No chunks were generated from the provided documents.");
  }

  // Collect chunk IDs for idempotent upserts
  const chunkIds = allChunks.map((doc) => doc.metadata.chunkId as string);

  console.log(`[Ingest] Upserting ${allChunks.length} chunks into Pinecone...`);

  const pineconeIndex = getPineconeIndex();

  // Connect to the existing Pinecone index
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
  });

  // addDocuments accepts an options object with { ids } for named vector IDs
  await vectorStore.addDocuments(allChunks, { ids: chunkIds });

  console.log(`[Ingest] Successfully ingested ${allChunks.length} chunks.`);

  return {
    filesProcessed: fileDetails.filter((f) => f.status === "success").length,
    chunksIngested: allChunks.length,
    fileDetails,
  };
}
