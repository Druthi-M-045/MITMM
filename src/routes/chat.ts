import { Router, Request, Response, NextFunction } from "express";
import { ingestDocuments } from "../services/ingest";
import { askRAG, ChatMessage } from "../services/rag";

export const chatRouter = Router();

// ---------------------------------------------------------------------------
// POST /ingest
// ---------------------------------------------------------------------------

/** Request body for /ingest */
interface IngestRequestBody {
  directory?: string;
}

/**
 * POST /ingest
 *
 * Loads all supported documents from a directory, splits them into chunks,
 * generates embeddings, and stores them in Pinecone.
 */
chatRouter.post(
  "/ingest",
  async (
    req: Request<object, object, IngestRequestBody>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { directory = "./documents" } = req.body;

      if (typeof directory !== "string" || directory.trim() === "") {
        res.status(400).json({
          error: 'Invalid request: "directory" must be a non-empty string.',
        });
        return;
      }

      console.log(`[POST /ingest] Starting ingestion from: ${directory}`);
      const result = await ingestDocuments(directory.trim());

      res.status(200).json({
        message: "Ingestion completed successfully.",
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /chat
// ---------------------------------------------------------------------------

/** Request body for /chat */
interface ChatRequestBody {
  question?: string;
  k?: number;
  filter?: Record<string, unknown>;
  chatHistory?: ChatMessage[];
}

/**
 * POST /chat
 *
 * Answers a question using the conversational RAG pipeline (retrieval + memory + Groq LLM).
 */
chatRouter.post(
  "/chat",
  async (
    req: Request<object, object, ChatRequestBody>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { question, k, filter, chatHistory } = req.body;

      if (typeof question !== "string" || question.trim() === "") {
        res.status(400).json({
          error: 'Invalid request: "question" must be a non-empty string.',
        });
        return;
      }

      console.log(`[POST /chat] Question: ${question.trim().slice(0, 100)}`);

      const response = await askRAG(question.trim(), {
        k: typeof k === "number" ? k : 5,
        filter: filter && typeof filter === "object" ? filter : undefined,
        chatHistory: Array.isArray(chatHistory) ? chatHistory : undefined,
      });

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }
);
