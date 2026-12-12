---
name: dwindle
description: Compress user prompts, reduce ChatGPT/LLM token usage, and track token & cost savings using the Dwindle API or MCP server.
---

# Dwindle Skill

Use **Dwindle** to compress verbose user prompts before sending them to an LLM, or to check cumulative token and cost savings.

## Endpoints (Live)
- **Base URL**: `https://dwindle.onrender.com`
- **MCP Endpoint**: `https://dwindle.onrender.com/mcp`
- **OpenAPI Spec**: `https://dwindle.onrender.com/openapi.json`

## Tools / Actions

### 1. Optimize Prompt
Send a `POST` request to `https://dwindle.onrender.com/api/optimize-prompt`:
```json
{
  "prompt": "Hello, could you please write me a java code for palindrome? Thank you!",
  "mode": "aggressive",
  "conciseOutputHint": false
}
```
Returns `optimizedPrompt`, `originalTokens`, `optimizedTokens`, `tokensSaved`, `savingsPercent`, and `estimatedCostSavedUsd`.

### 2. Get Token Stats
Send a `GET` request to `https://dwindle.onrender.com/api/stats` to retrieve cumulative `totalRequests`, `cacheHits`, `totalTokensSaved`, and `totalEstimatedCostSavedUsd`.
