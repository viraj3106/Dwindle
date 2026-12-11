# Dwindle — ChatGPT Token Saver Plugin

**Dwindle** reduces ChatGPT / OpenAI token usage and API cost by:
1. **Compressing input prompts** (stripping conversational filler and normalizing whitespace).
2. **Enforcing concise output** via a minimal-token system prompt.
3. **Caching repeated queries** to disk (`data/cache.json`) so identical requests cost 0 tokens.
4. **Tracking savings** (`data/stats.json`) with exact `js-tiktoken` counts.

## Quickstart

```powershell
cp .env.example .env
npm install
npm run dev
```

## API Endpoints
- `GET /health` — Health check
- `GET /openapi.json` — OpenAPI 3.1.0 spec for Custom GPT Actions
- `POST /api/optimize-prompt` — Compress a prompt and return token savings
- `POST /api/chat` — Optimize, check cache, and proxy to OpenAI (requires `OPENAI_API_KEY`)
- `GET /api/stats` — Cumulative token & cost savings

If `DWINDLE_API_KEY` is set in `.env`, pass `x-api-key: <key>` or `Authorization: Bearer <key>` on `/api/*` requests.

## Docker Deployment

```powershell
docker build -t dwindle .
docker run -p 3000:3000 --env-file .env dwindle
```
