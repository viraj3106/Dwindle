import type { Request, Response, NextFunction } from "express";

export function apiKeyAuth(req: Request, res: Response, next: NextFunction): void {
  const expectedKey = process.env.DWINDLE_API_KEY;
  if (!expectedKey) {
    // Auth is optional when DWINDLE_API_KEY is not configured (e.g. local dev)
    next();
    return;
  }

  const headerKey = req.header("x-api-key");
  const authHeader = req.header("authorization");
  const bearerKey = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : undefined;

  if (headerKey === expectedKey || bearerKey === expectedKey) {
    next();
    return;
  }

  res.status(401).json({ error: "Unauthorized: invalid or missing API key" });
}
