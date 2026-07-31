import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import * as path from "path";
import * as fs from "fs";
import { ingestSingleFile } from "../services/ingest";

export const uploadRouter = Router();

// Ensure ./documents directory exists
const uploadDir = path.resolve("./documents");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Disk Storage Configuration
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    // Preserve original filename
    cb(null, file.originalname);
  },
});

// File filter for .pdf and .txt files
const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".pdf" || ext === ".txt") {
    cb(null, true);
  } else {
    cb(new Error("Only .pdf and .txt files are supported for upload."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB limit
  },
});

/**
 * POST /upload
 *
 * Accepts single file upload (field name: 'file'), saves to ./documents,
 * and ingests vector embeddings into Pinecone.
 */
uploadRouter.post(
  "/upload",
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No file was uploaded." });
        return;
      }

      console.log(`[POST /upload] Uploaded file: ${req.file.originalname}`);

      // Ingest the uploaded file into Pinecone
      const result = await ingestSingleFile(req.file.path);

      res.status(200).json({
        message: `File '${req.file.originalname}' uploaded and ingested successfully.`,
        filename: req.file.originalname,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }
);
