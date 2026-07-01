# Spur Take-Home: AI Live Chat Agent

A mini customer support chat widget for **Bloom & Co.**, a fictional e-commerce store. Users chat with an AI agent powered by **Groq** that answers FAQs about shipping, returns, and support hours. Conversations are persisted in SQLite and restored on page reload.

## Quick Start

### Prerequisites

- Node.js 18+
- A [Groq API key](https://console.groq.com/)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env and set GROQ_API_KEY
npm run dev
```

Server runs at `http://localhost:3001`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` → backend.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GROQ_API_KEY` | Yes | — | Groq API key ([console.groq.com](https://console.groq.com/)) |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | Groq model (e.g. `llama-3.1-8b-instant`) |
| `PORT` | No | `3001` | Backend port |
| `CORS_ORIGIN` | No | `*` | Allowed CORS origin |
| `VITE_API_URL` | No | `/api` | Frontend API base (set for production) |

## API

### `POST /chat/message`

```json
{ "message": "What's your return policy?", "sessionId": "optional-uuid" }
```

Response:

```json
{ "reply": "...", "sessionId": "uuid" }
```

### `GET /chat/history/:sessionId`

Returns past messages for a session (used on page reload).

## Database

SQLite database is auto-created at `backend/data/chat.db` on first run (via sql.js — pure WASM, no native build tools). No migrations needed.

**Schema:**

- `conversations` — `id`, `created_at`
- `messages` — `id`, `conversation_id`, `sender` (`user` | `ai`), `text`, `created_at`

Store FAQ knowledge is embedded in the LLM system prompt (`backend/src/db/schema.ts`).

## Architecture

```
backend/
  src/
    index.ts          # Express app entry
    routes/chat.ts    # HTTP handlers
    services/
      chat.ts         # Orchestration: persist → LLM → persist
      llm.ts          # Groq wrapper + prompt + error mapping
    db/
      index.ts        # SQLite queries
      schema.ts       # Store knowledge (FAQ)

frontend/
  src/
    App.svelte        # Chat widget UI
    lib/api.ts        # API client + session localStorage
```

**Layers:** Routes → Services → DB/LLM. The LLM integration is isolated in `llm.ts` so swapping providers or adding channels (WhatsApp, etc.) later only touches that module.

**Session handling:** `sessionId` is a conversation UUID. The frontend stores it in `localStorage` and fetches history on load.

## LLM Notes

- **Provider:** [Groq](https://console.groq.com/) (`llama-3.3-70b-versatile` by default — fast inference)
- **SDK:** OpenAI-compatible client pointed at `https://api.groq.com/openai/v1`
- **Prompting:** System prompt includes hardcoded store knowledge + instructions to stay on-policy. Last 20 messages sent as conversation history.
- **Guardrails:** Max 512 output tokens, 4000-char input truncation, friendly error messages for 401/429/5xx/timeouts
- **Cost control:** History capped at 20 messages; Groq's free tier is generous for demos

## Production Build

```bash
# Backend
cd backend && npm run build && npm start

# Frontend
cd frontend && npm run build
# Serve dist/ with any static host; set VITE_API_URL to your backend URL
```

Deploy backend (e.g. Render) and frontend (e.g. Vercel/Netlify) separately. Point `VITE_API_URL` at the deployed backend and set `CORS_ORIGIN` on the backend to your frontend URL.

## Trade-offs & If I Had More Time

- **SQLite** — zero setup for reviewers; would use PostgreSQL in production
- **No Redis** — not needed at this scale; would cache FAQ embeddings or rate-limit per session
- **No streaming** — simpler request/response; would add SSE for token streaming
- **No auth** — session ID in localStorage is enough for the exercise
- **Would add:** structured logging, request rate limiting, unit tests for validation/LLM error mapping, Docker Compose for one-command local start

## Testing Manually

1. Ask "What's your return policy?" — should cite 30-day window
2. Ask "Do you ship to Europe?" — should say USA/Canada only
3. Reload the page — conversation history should restore
4. Send an empty message — send button stays disabled
5. Remove/invalid `GROQ_API_KEY` — friendly error in chat, no crash
