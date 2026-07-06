# Concurrent Image-Recognition Service

A full-stack web app that analyzes **facial expressions in Wikipedia images**. Give it a topic and it
fetches the relevant Wikipedia images, runs face/expression detection on them concurrently, and (optionally)
expands to neighboring topics — all behind a responsive, non-blocking API.

The focus of the project is **concurrency and resilience**: fanning out many external API calls in
parallel while staying within rate limits and recovering from transient failures.

## How it works

```
  React UI ──POST /job──►  Express backend  ──►  Wikipedia API (fetch images)
     ▲                          │                       │
     │  GET /job/:id (poll)     │                       ▼
     └──────────────────────────┘                 Google Vision API (face/expression detection)
```

- **Long-running-operation + polling** — `POST /job` starts an analysis and returns immediately with a
  job id; the client polls `GET /job/:id` for incremental results, so the server never blocks.
- **Concurrent fan-out** — Wikipedia image fetches and Google Vision detections run in parallel with
  `Promise.all`.
- **Rate limiting** — `p-limit` semaphores cap concurrent Wikipedia and Vision calls (globally shared)
  so the app is fast but never floods the upstream APIs.
- **Resilience** — a retry wrapper (`withRetry`) retries transient failures with a short delay; the
  backend returns `503` when too many jobs are in flight (load shedding).
- **Incremental results** — the main topic's images are analyzed first and returned right away, then
  neighbor topics stream in as they resolve.

## Layout

| Directory | Contents |
|---|---|
| `src/` | Express backend: job orchestration, Wikipedia & Vision clients, concurrency utilities |
| `frontend/` | React + TypeScript UI |
| `tests/`, `tests_util/` | Jest test suites for concurrency & error behavior |

## Tech Stack

TypeScript · Node.js · Express · React · async/await · `Promise.all` · `p-limit` · Jest

## Run

```bash
npm install
npm run build
npm start          # backend serves the built frontend
# tests
npm test
```

> Requires API access/credentials for the Wikipedia and Google Vision APIs (configure via env).
