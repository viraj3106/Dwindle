import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { compressPrompt, countTokens } from "./optimizer.js";
import { ResponseCache } from "./cache.js";
import { statsTracker } from "./stats.js";
import { apiKeyAuth } from "./middleware/auth.js";
import { handleMcpRequest } from "./mcp.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: "256kb" }));
app.use(express.static(path.resolve(__dirname, "..", "public")));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX ?? 100),
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api", apiLimiter, apiKeyAuth);

const cache = new ResponseCache(
  1000 * 60 * 60,
  process.env.NODE_ENV === "test"
    ? null
    : path.resolve(process.cwd(), "data", "cache.json")
);

const optimizeSchema = z.object({
  prompt: z.string().min(1, "prompt is required"),
  mode: z.enum(["light", "aggressive"]).optional().default("light"),
  conciseOutputHint: z.boolean().optional().default(false),
  provider: z.enum(["openai", "gemini", "claude", "grok", "general"]).optional().default("general"),
});

const chatSchema = z.object({
  prompt: z.string().min(1, "prompt is required"),
  mode: z.enum(["light", "aggressive"]).optional().default("aggressive"),
  model: z.string().optional().default("gpt-4o-mini"),
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", plugin: "Dwindle", version: "1.0.0" });
});

app.post("/mcp", async (req, res) => {
  await handleMcpRequest(req, res);
});

app.get("/mcp", (_req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Use POST /mcp for MCP requests" },
    id: null,
  });
});

app.get("/openapi.json", (_req, res) => {
  const specPath = path.resolve(__dirname, "..", "openapi.json");
  if (fs.existsSync(specPath)) {
    res.type("application/json").send(fs.readFileSync(specPath, "utf-8"));
  } else {
    res.status(404).json({ error: "openapi.json not found" });
  }
});

app.post("/api/optimize-prompt", (req, res) => {
  const parsed = optimizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { prompt, mode, conciseOutputHint, provider } = parsed.data;
  const result = compressPrompt(prompt, mode, conciseOutputHint, provider);

  statsTracker.record(
    result.originalTokens,
    result.optimizedTokens,
    result.estimatedCostSavedUsd,
    false
  );

  res.json({
    plugin: "Dwindle",
    ...result,
  });
});

app.post("/api/chat", async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { prompt, mode, model } = parsed.data;
  const optimization = compressPrompt(prompt, mode, false);

  const cached = cache.get(optimization.optimizedPrompt);
  if (cached) {
    statsTracker.record(
      optimization.originalTokens,
      0,
      optimization.estimatedCostSavedUsd,
      true
    );
    res.json({
      plugin: "Dwindle",
      cacheHit: true,
      response: cached.response,
      originalTokens: optimization.originalTokens,
      optimizedTokens: 0,
      tokensSaved: optimization.originalTokens,
    });
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    res.status(501).json({
      error: "OPENAI_API_KEY is not configured in environment",
      optimization,
    });
    return;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are Dwindle, a concise assistant. Reply with the shortest accurate answer or code only, avoiding unnecessary prose.",
          },
          { role: "user", content: optimization.optimizedPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: errText });
      return;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = data.choices?.[0]?.message?.content ?? "";
    const outputTokens = countTokens(reply);

    cache.set(optimization.optimizedPrompt, reply, optimization.tokensSaved);
    statsTracker.record(
      optimization.originalTokens,
      optimization.optimizedTokens,
      optimization.estimatedCostSavedUsd,
      false
    );

    res.json({
      plugin: "Dwindle",
      cacheHit: false,
      response: reply,
      inputOptimization: optimization,
      outputTokens,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

app.get("/api/stats", (_req, res) => {
  res.json({
    plugin: "Dwindle",
    ...statsTracker.getStats(),
    cacheEntries: cache.size(),
  });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (!res.headersSent) {
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

const PORT = Number(process.env.PORT ?? 3000);
if (process.env.NODE_ENV !== "test") {
  const server = app.listen(PORT, () => {
    console.log(`Dwindle plugin server running on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
