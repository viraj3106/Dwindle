import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";
import { z } from "zod";
import { compressPrompt } from "./optimizer.js";
import { statsTracker } from "./stats.js";

function createDwindleMcpServer(): McpServer {
  const server = new McpServer({
    name: "Dwindle",
    version: "1.0.0",
  });

  server.tool(
    "optimize_prompt",
    "Compress a user prompt to reduce ChatGPT token usage and cost",
    {
      prompt: z.string().min(1).describe("The original user prompt"),
      mode: z
        .enum(["light", "aggressive"])
        .optional()
        .default("aggressive")
        .describe("Compression aggressiveness"),
      conciseOutputHint: z
        .boolean()
        .optional()
        .default(false)
        .describe("Append a concise-output hint"),
      provider: z
        .enum(["openai", "gemini", "claude", "grok", "general"])
        .optional()
        .default("general")
        .describe("Target AI provider"),
    },
    async ({ prompt, mode, conciseOutputHint, provider }) => {
      const result = compressPrompt(prompt, mode, conciseOutputHint, provider);
      statsTracker.record(
        result.originalTokens,
        result.optimizedTokens,
        result.estimatedCostSavedUsd,
        false
      );
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "get_token_stats",
    "Get cumulative tokens and estimated USD cost saved by Dwindle",
    {},
    async () => {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(statsTracker.getStats(), null, 2),
          },
        ],
      };
    }
  );

  return server;
}

export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  const server = createDwindleMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : "Internal MCP error",
        },
        id: null,
      });
    }
  }
}
