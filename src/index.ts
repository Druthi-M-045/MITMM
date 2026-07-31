import express, { Application, Request, Response, NextFunction } from "express";
import cors from "cors";
import morgan from "morgan";
import path from "path";
import { env } from "./config/env";
import { chatRouter } from "./routes/chat";
import { documentRouter } from "./routes/documentRoutes";
import { apiKeyAuth } from "./middleware/auth";

// ---------------------------------------------------------------------------
// App initialisation
// ---------------------------------------------------------------------------

const app: Application = express();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// Cross-Origin Resource Sharing
app.use(cors());

// Parse JSON request bodies
app.use(express.json({ limit: "1mb" }));

// HTTP request logging
app.use(morgan("combined"));

// Serve static frontend files (Web UI Interface)
const publicPath = path.join(__dirname, "../public");
app.use(express.static(publicPath));

// API Key Authentication middleware (enforced if API_KEY is set in .env)
app.use(apiKeyAuth);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/**
 * GET /health
 */
app.get("/health", (_req: Request, res: Response) => {
  const hasOpenAI = Boolean(env.OPENAI_API_KEY && !env.OPENAI_API_KEY.includes("..."));
  const hasGroq = Boolean(env.GROQ_API_KEY && !env.GROQ_API_KEY.includes("..."));
  const hasPinecone = Boolean(env.PINECONE_API_KEY && !env.PINECONE_API_KEY.includes("..."));

  res.status(200).json({
    status: hasOpenAI && hasGroq && hasPinecone ? "ok" : "needs_configuration",
    timestamp: new Date().toISOString(),
    service: "rag-api",
    keysConfigured: {
      openai: hasOpenAI,
      groq: hasGroq,
      pinecone: hasPinecone,
    },
  });
});

// Main API routes
app.use("/", chatRouter);
app.use("/", documentRouter);

// ---------------------------------------------------------------------------
// 404 Handler
// ---------------------------------------------------------------------------

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: "Not Found",
    message: "The requested endpoint does not exist.",
  });
});

// ---------------------------------------------------------------------------
// Global Error Handler
// ---------------------------------------------------------------------------

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[Error]", err);

  const statusCode =
    err instanceof Error && "status" in err
      ? (err as Error & { status: number }).status
      : 500;

  let message =
    err instanceof Error
      ? err.message
      : "An unexpected error occurred. Please try again.";

  // User-friendly error message for invalid API keys
  if (message.includes("Incorrect API key provided") || message.includes("invalid_api_key") || message.includes("401")) {
    message = "Authentication Failed: Please add your real OPENAI_API_KEY, GROQ_API_KEY, and PINECONE_API_KEY to the .env file in your project folder.";
  }

  res.status(statusCode).json({
    error: statusCode === 500 ? "Internal Server Error" : "Authentication Error",
    message,
  });
});

// ---------------------------------------------------------------------------
// Server startup
// ---------------------------------------------------------------------------

const PORT = env.PORT;

const server = app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║          RAG Intelligence Studio (TypeScript)             ║
╠═══════════════════════════════════════════════════════════╣
║  Status  : Running                                        ║
║  Web UI  : http://localhost:${String(PORT).padEnd(29)} ║
╠═══════════════════════════════════════════════════════════╣
║  Endpoints:                                               ║
║  POST   /ingest              - Ingest documents           ║
║  POST   /chat                - Ask a question (w/ history)║
║  DELETE /documents/:filename - Delete document vectors    ║
║  GET    /health              - Health check               ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

process.on("SIGTERM", () => {
  console.log("[Server] SIGTERM received. Shutting down gracefully...");
  server.close(() => {
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("[Server] SIGINT received. Shutting down gracefully...");
  server.close(() => {
    process.exit(0);
  });
});

export default app;
