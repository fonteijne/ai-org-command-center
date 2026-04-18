# AI Org Command Center

A full-stack web app simulating "NexGen AI" — a 7-person AI consulting agency where every executive is a real Claude-powered agent with tool-use, configurable budgets, and optional autonomy.

## Architecture

Monorepo (pnpm workspaces). Three artifacts:

- `artifacts/api-server` — Express + Drizzle backend, port 8080. Owns the agent runtime, heartbeat loop, and all REST + SSE endpoints. Routes mounted under `/api`.
- `artifacts/command` — React + Vite frontend, port 24576, mounted at `/command`. Boardroom dashboard, per-agent profile pages, streaming CEO chat, org-wide activity feed.
- `artifacts/mockup-sandbox` — Component preview sandbox, port 8081 (unused by this product, kept from scaffold).

Shared packages under `lib/`:
- `lib/api-spec` — OpenAPI 3.1 spec, source of truth for the API contract.
- `lib/api-zod` + `lib/api-client-react` — codegen output (Orval) for typed Zod schemas and React Query hooks.
- `lib/db` — Drizzle schema and connection pool.
- `lib/integrations-anthropic-ai` — Anthropic-SDK-shaped client pointed at an external **LiteLLM** proxy (`/v1/messages` Anthropic-compatible endpoint). Configured via `LITELLM_BASE_URL` + `LITELLM_API_KEY` secrets.

## Data model

`agents`, `agentTokenUsage`, `agentKpis`, `activityEvents`, `delegations`, `anthropicConversations`, `anthropicMessages`. Seeded with 7 executives, ~25 KPIs, and a starting activity event per agent.

## LLM gateway (LiteLLM)

All LLM traffic goes through an externally-hosted LiteLLM deployment via its Anthropic-compatible `/v1/messages` endpoint. The Anthropic SDK is reused as a generic client: `baseURL = LITELLM_BASE_URL`, `apiKey = LITELLM_API_KEY` (both Replit secrets). Per-agent `selectedModel` strings are forwarded to LiteLLM verbatim — LiteLLM owns the mapping from those labels (e.g. `claude-sonnet-4-6`, `gpt-4o`, `azure/prod-sonnet`) to upstream providers, so the labels in this app are deliberately not validated against a fixed list.

## Agent runtime (`artifacts/api-server/src/lib/agentEngine.ts`)

Each agent runs through the Messages API (via LiteLLM) with three tools available to the model itself:
- `delegate_to(targetRole, task)` — recursively invokes another agent (max depth 3, cycle-protected).
- `update_kpi(metricKey, value, trend)` — writes to `agentKpis`.
- `post_to_feed(eventType, title, description)` — appends to `activityEvents`.

Token usage is recorded per-agent on every LiteLLM call; budgets (daily + monthly) are enforced before each call and the agent is short-circuited with a budget-reached message when exceeded. USD cost is a best-effort estimate (Anthropic public pricing for known labels, sonnet-class fallback otherwise).

## Heartbeat (`artifacts/api-server/src/lib/heartbeat.ts`)

Background loop ticks every 60 s. For every agent with `autonomyEnabled = true`, it runs one autonomy step (an LLM call via LiteLLM, seeded with the agent's `currentFocus`). Disabled by default for all agents. Manual ticks are available per-agent and org-wide via REST endpoints.

## Frontend pages

- `/command/` — Boardroom: org KPIs, agent grid, live feed, "Trigger Org Tick" button.
- `/command/agents/:id` — Agent profile: bio, system prompt, KPIs, token usage, model + budget + autonomy editor, manual tick.
- `/command/chat` — Streaming CEO chat (SSE).
- `/command/feed` — Filterable activity feed.

## Notable platform notes

- `.replit` `[[ports]]` must explicitly map every artifact's local port — `createArtifact` does NOT update it. Use `verifyAndReplaceDotReplit` to add the entry, otherwise the workflow will fail with `DIDNT_OPEN_A_PORT` even though the dev server is binding successfully.
- The frontend's hand-rolled `fetch` for the SSE chat uses a root-relative `/api/...` URL (not `BASE_URL`-prefixed) so it hits the api-server through the platform proxy instead of `/command/api/...`.
