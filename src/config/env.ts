import * as dotenv from "dotenv";
import { z } from "zod";

// Load .env file first
dotenv.config();

/**
 * Zod schema for all required environment variables.
 * Validation runs at startup to fail fast with clear error messages.
 */
const envSchema = z.object({
  OPENAI_API_KEY: z
    .string()
    .min(1, "OPENAI_API_KEY is required"),
  GROQ_API_KEY: z
    .string()
    .min(1, "GROQ_API_KEY is required"),
  PINECONE_API_KEY: z
    .string()
    .min(1, "PINECONE_API_KEY is required"),
  PINECONE_INDEX_NAME: z
    .string()
    .min(1, "PINECONE_INDEX_NAME is required"),
  PORT: z
    .string()
    .optional()
    .default("3000")
    .transform((v) => parseInt(v, 10)),
  API_KEY: z
    .string()
    .optional(),
});

/**
 * Parsed and validated environment configuration.
 * Throws at startup if any required variable is missing.
 */
function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  - ${e.path.join(".")}: ${e.message}`)
      .join("\n");
    throw new Error(
      `Environment validation failed:\n${errors}\n\nCopy .env.example to .env and fill in the required values.`
    );
  }
  return result.data;
}

export const env = validateEnv();
