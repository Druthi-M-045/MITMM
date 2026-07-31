import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";

/**
 * Authentication middleware.
 * If API_KEY is configured in .env, validates incoming requests for a matching X-API-Key header.
 * If API_KEY is not configured in .env, authentication is bypassed (allows local development without auth setup).
 */
export function apiKeyAuth(req: Request, res: Response, next: NextFunction): void {
  const configuredApiKey = env.API_KEY;

  // If no API_KEY is set in environment, skip auth check
  if (!configuredApiKey) {
    return next();
  }

  const clientKey = req.headers["x-api-key"] || req.headers["X-API-Key"];

  if (!clientKey || clientKey !== configuredApiKey) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Missing or invalid X-API-Key header.",
    });
    return;
  }

  next();
}
