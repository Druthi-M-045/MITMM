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
 * Processes and ingests a single file into Pinecone.
 *
 * @param filePath - Path to the file on disk
 */
export async function ingestSingleFile(filePath: string): Promise<IngestResult> {
  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`File not found: ${resolvedPath}`);
  }

  const filename = path.basename(resolvedPath);
  const ext = path.extname(resolvedPath).toLowerCase();
  const loader = SUPPORTED_EXTENSIONS[ext];

  if (!loader) {
    throw new Error(`Unsupported file format '${ext}'. Supported formats: .pdf, .txt`);
  }

  console.log(`[IngestSingle] Loading and chunking: ${filename}`);

  const docs = await loader(resolvedPath);
  const chunks = await splitDocuments(docs);

  if (chunks.length === 0) {
    throw new Error(`No text content found in file ${filename}`);
  }

  const chunkIds = chunks.map((doc) => doc.metadata.chunkId as string);

  console.log(`[IngestSingle] Upserting ${chunks.length} chunks into Pinecone for ${filename}...`);

  const pineconeIndex = getPineconeIndex();
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
  });

  await vectorStore.addDocuments(chunks, { ids: chunkIds });

  console.log(`[IngestSingle] Successfully ingested ${filename} (${chunks.length} chunks).`);

  return {
    filesProcessed: 1,
    chunksIngested: chunks.length,
    fileDetails: [{ filename, chunks: chunks.length, status: "success" }],
  };
}

/**
 * Scans a directory for supported files, splits them into chunks,
 * generates embeddings, and upserts vectors into Pinecone.
 *
 * @param directory - Path to the directory containing documents
 * @returns Summary of the ingestion result
 */
export async function ingestDocuments(directory: string): Promise<IngestResult> {
  const resolvedDir = path.resolve(directory);

  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    throw new Error(`Directory not found: ${resolvedDir}`);
  }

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

  const chunkIds = allChunks.map((doc) => doc.metadata.chunkId as string);

  console.log(`[Ingest] Upserting ${allChunks.length} chunks into Pinecone...`);

  const pineconeIndex = getPineconeIndex();
  const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
  });

  await vectorStore.addDocuments(allChunks, { ids: chunkIds });

  console.log(`[Ingest] Successfully ingested ${allChunks.length} chunks.`);

  return {
    filesProcessed: fileDetails.filter((f) => f.status === "success").length,
    chunksIngested: allChunks.length,
    fileDetails,
  };
}
