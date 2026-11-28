# NotulAgentic

NotulAgentic is a desktop app that turns meeting recordings, documents, spreadsheets, and exported WhatsApp chats into short summaries, decisions, and task lists. You choose how it works: a deterministic mode that runs fully offline and gives the same result every time, or an LLM mode that uses a local model or any OpenAI-compatible provider. Numbers are always computed by code, and every point links back to the page, slide, timestamp, or message it came from.

> Status: Early development — M0–M3 verified (deterministic mode + OpenAI-compatible LLM gateway, citations/number validation, onboarding wizard, and Settings). M4 (meeting transcription) starting next.

## Why

- Meeting notes are often written late, and agreed tasks get lost across long documents, busy group chats, and unexplained spreadsheets.
- General cloud AI tools send confidential files to external servers and frequently invent numbers.
- NotulAgentic lets you choose between deterministic mode (no LLM) and LLM mode (local or cloud), with numbers always calculated by code.
- Every summary point cites its source (page, slide, cell/metric, timestamp, or chat line), and the app can run 100% offline.

## Features

Deterministic mode and OpenAI-compatible LLM mode are implemented for documents, spreadsheets, and WhatsApp exports. Meeting transcription is planned for M4.

| Input type | Without an LLM (shipped) | With an LLM (shipped) |
|---|---|---|
| Documents (PDF, DOCX, PPTX, TXT, MD) | Headings/slide outline, deterministic TextRank extractive summary, keywords, entities (dates, deadlines, currency, percent, email, phone), candidate tasks and decisions with page/slide citations | Abstractive summary, decisions, tasks, open questions, and risks via map-reduce with validated citations |
| Data (XLSX, CSV) | Per-sheet and per-column statistics (sum, mean, median, min, max, std, Q1/Q3, IQR outliers), duplicate row counts, daily/monthly trends, interactive trend charts | Narrative explanation grounded strictly in computed metrics, with automatic number validation (`number_mismatch` warning) |
| WhatsApp chats (`.txt` / `.zip`) | Message counts per author, busiest hour/day, shared links and files, `@mentions`, unanswered questions (120 min window), candidate tasks and decisions | Topic summary, decisions, tasks, and open questions with message-line citations |
| Export | DOCX, Markdown, and clipboard copy | Same |

## How it works

NotulAgentic bundles a local Node.js runtime, a TypeScript **Engine** (Fastify HTTP server), and an embedded **n8n** instance inside an Electron desktop app.

- **Renderer (React)** handles the UI only.
- **Main process (Electron)** supervises child processes, assigns random `127.0.0.1` ports, generates session tokens, and stores API keys in OS-backed `safeStorage`.
- **Engine (Node.js)** performs file parsing, deterministic statistics, extractive summaries, transcription, citation and number validation, SQLite storage, and acts as the LLM gateway.
- **n8n** orchestrates step order, map-reduce chunking, branching between deterministic mode and LLM mode, and retries.

API keys never pass through n8n and are never written in plain text. The Engine injects keys in memory only when calling a configured provider, and large binary files stay local to the Engine rather than entering n8n execution logs.

```mermaid
flowchart LR
  subgraph Desktop[Electron App]
    R[Renderer: React UI]
    M[Main process: supervisor, IPC, safeStorage]
  end
  subgraph Runtime[Bundled Node.js 24]
    E[Engine: local HTTP<br/>parsing, stats, extractive,<br/>LLM gateway, SQLite]
    N[n8n: workflow orchestration]
  end
  P[LLM Providers<br/>local or cloud]

  R <-->|IPC| M
  M -->|spawn + health check| E
  M -->|spawn + health check| N
  R -->|HTTP 127.0.0.1 + token| E
  E -->|POST webhook + secret| N
  N -->|HTTP tools: /tools/*, /llm/chat| E
  E -->|keys from main via IPC| P
```

## Choosing a mode

| | Without an LLM (Deterministic mode) | With an LLM (LLM mode) |
|---|---|---|
| Summary style | Important sentences extracted verbatim from the file | Rewritten to be shorter and easier to read |
| Task list | Only sentences matching trigger words such as "tolong", "deadline", or "besok" | Understands intent (who, what, when) even when stated indirectly |
| Meeting decisions | Cannot be separated from regular sentences | Separated into decisions, risks, and open questions |
| Consistency | Identical output for the same file | May vary slightly between runs |
| Error risk | Does not invent facts, but can miss implied points | Can invent details; every point includes a source citation for verification |
| Privacy | 100% on your laptop | Local: stays on your laptop. Cloud: processed content is sent to the chosen provider |
| Speed | Seconds | Slower, depending on the model and file length |
| Cost | Free | Local is free but needs capable hardware; cloud free tiers have limits; paid tiers charge per usage |
| Hardware needs | Lightweight | Local models require large RAM |
| Mixed and informal language | Limited | Much better |

### Spreadsheets and CSV files

For data files (XLSX and CSV), numbers are always computed without an LLM. Totals, averages, trends, and outliers are calculated by code so the math stays exact. When LLM mode is enabled, the model only receives the computed statistical summary (never the raw file) to write a short narrative, and every number in the narrative is checked against the computed metrics.

## Supported model providers

Base URLs and provider presets are planned for M3. Free tiers and quotas are set by each provider and can change at any time.

| Provider | Category |
|---|---|
| Ollama | Local |
| LM Studio | Local |
| Groq | Cloud (free tier available) |
| Google Gemini | Cloud (free tier available) |
| OpenRouter | Cloud (free models available) |
| OpenAI | Paid |
| Anthropic | Paid |
| DeepSeek | Paid |
| Mistral | Paid |
| Custom (OpenAI-compatible) | User-defined |

## Installation

Not yet available. Desktop installers (`.exe`, `.dmg`, `.AppImage`) are planned for M6.

## Development

Prerequisites:

- Node.js 24.15.0 or newer
- pnpm 10 or newer
- Git

Clone the repository and install dependencies:

```bash
git clone https://github.com/makhdanramadhan-ui/notulagentic.git
cd notulagentic
pnpm install
pnpm setup:runtime
pnpm build
```

Run checks and unit tests:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Run the M0 desktop spike app:

```bash
pnpm dev:desktop
```

Track current progress in [PROGRESS.md](PROGRESS.md) and verified technical decisions in [docs/DECISIONS.md](docs/DECISIONS.md).

## Evaluation

Evaluation datasets (`docs-20`, `data-10`, `meetings-10`, `chats-10`) and benchmark reports (`eval/reports/`) will be added in M5.

## Roadmap

- [x] **M0 — Repository and embedded n8n spike**: public repo and README, Electron launching bundled Node 24 + n8n + hello Engine, CLI workflow import and publish, authenticated webhook round-trip, clean shutdown (verified on Windows; macOS pending CI).
- [x] **M1 — Core Engine**: parsers (PDF, DOCX, PPTX, TXT, MD, CSV, XLSX, WhatsApp), deterministic TextRank, entity detection, data statistics, SQLite store, job API with SSE.
- [x] **M2 — Deterministic workflows and core UI**: 4 deterministic n8n workflows, Glassmorphism + Neumorphism design system, core desktop screens, DOCX/Markdown export, real-n8n E2E and axe accessibility checks (0 serious/critical violations).
- [x] **M3 — LLM integration**: OpenAI-compatible client, provider presets, `safeStorage` key handling, prompts, schema/citation/number validation, map-reduce, FR-JOB-07 error handling, onboarding wizard and settings.
- [ ] **M4 — Meeting transcription**: bundled `ffmpeg` and `whisper.cpp`, checksum-verified model download, provider transcription, meeting workflow.
- [ ] **M5 — Evaluation and polish**: benchmark suites, `pnpm eval`, README comparison table, hardware-based local model recommendations, Compare and Workflow screens.
- [ ] **M6 — Release v1.0.0**: installers for Windows, macOS, and Linux, update notifications, `CONTRIBUTING.md`, demo video.

## Contributing

NotulAgentic is in early development. See [docs/PRD.md](docs/PRD.md) for product specifications and [PROGRESS.md](PROGRESS.md) for current task status. A dedicated `CONTRIBUTING.md` guide will be added before v1.0.0.

## License

NotulAgentic source code is licensed under the [MIT License](LICENSE). The bundled n8n component is distributed unmodified under the n8n Sustainable Use License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
