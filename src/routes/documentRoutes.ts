import { Router, Request, Response, NextFunction } from "express";
import { deleteDocumentByFilename } from "../services/documentService";

export const documentRouter = Router();

/**
 * DELETE /documents/:filename
 *
 * Removes all vector chunks matching the specified filename from Pinecone.
 */
documentRouter.delete(
  "/documents/:filename",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { filename } = req.params;

      if (!filename || filename.trim() === "") {
        res.status(400).json({ error: "Filename parameter is required." });
        return;
      }

      console.log(`[DELETE /documents/${filename}] Request received.`);
      const result = await deleteDocumentByFilename(filename.trim());

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);
