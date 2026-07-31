import { getPineconeIndex } from "../config/pinecone";

export interface DeleteDocumentResult {
  filename: string;
  success: boolean;
  message: string;
}

/**
 * Deletes all vector chunks matching a specific filename from the Pinecone index using metadata filter.
 *
 * @param filename - Name of the file to delete (e.g. "sample.txt")
 */
export async function deleteDocumentByFilename(filename: string): Promise<DeleteDocumentResult> {
  const index = getPineconeIndex();

  try {
    // Delete vectors matching metadata filter filename == filename
    await index.deleteMany({
      filename: filename,
    });

    return {
      filename,
      success: true,
      message: `All vectors associated with '${filename}' have been deleted from Pinecone.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to delete document '${filename}': ${message}`);
  }
}
