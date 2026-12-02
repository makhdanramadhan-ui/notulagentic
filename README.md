# NotulAgentic

NotulAgentic is a desktop app that turns meeting recordings, documents, spreadsheets, and exported WhatsApp chats into short summaries, decisions, and task lists. You choose how it works: a deterministic mode that runs fully offline and gives the same result every time, or an LLM mode that uses a local model or any OpenAI-compatible provider. Numbers are always computed by code, and every point links back to the page, slide, timestamp, or message it came from.

> Status: Released for Windows, macOS (Apple Silicon and Intel), and Linux. See [GitHub Releases](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest). Multi-model benchmarks are still pending.

![Offline summary of a PDF with page citations and the source sentence](docs/screenshots/document.webp)

## Why

- Meeting notes are often written late, and agreed tasks get lost across long documents, busy group chats, and unexplained spreadsheets.
- General cloud AI tools send confidential files to external servers and frequently invent numbers.
- NotulAgentic lets you choose between deterministic mode (no LLM) and LLM mode (local or cloud), with numbers always calculated by code.
- Every summary point cites its source (page, slide, cell/metric, timestamp, or chat line), and the app can run 100% offline.

## Features

Deterministic mode and OpenAI-compatible LLM mode are supported for documents, spreadsheets, WhatsApp exports, and meeting audio/video recordings.

| Input type | Without an LLM (shipped) | With an LLM (shipped) |
|---|---|---|
| Documents (PDF, DOCX, PPTX, TXT, MD) | Headings/slide outline, deterministic TextRank extractive summary, keywords, entities (dates, deadlines, currency, percent, email, phone), candidate tasks and decisions with page/slide citations | Abstractive summary, decisions, tasks, open questions, and risks via map-reduce with validated citations |
| Data (XLSX, CSV) | Per-sheet and per-column statistics (sum, mean, median, min, max, std, Q1/Q3, IQR outliers), duplicate row counts, daily/monthly trends, interactive trend charts | Narrative explanation grounded strictly in computed metrics, with automatic number validation (`number_mismatch` warning) |
| WhatsApp chats (`.txt` / `.zip`) | Message counts per author, busiest hour/day, shared links and files, `@mentions`, unanswered questions (120 min window), candidate tasks and decisions | Topic summary, decisions, tasks, and open questions with message-line citations |
| Meetings (MP3, M4A, WAV, MP4, WEBM) | Timestamped transcript via local `whisper.cpp` + `ffmpeg` or provider, extractive summary, candidate tasks | Timestamped transcript plus structured meeting notes, decisions, tasks, and open questions |
| Automation Routines | Manual block builder for scheduled folder, email (IMAP/SMTP), Telegram, WhatsApp export folder, and local history routines with deterministic summaries and stats | Natural-language chat builder that plans routines from validated blocks with automatic repair, permission review card, and dry-run preview |
| Export | DOCX, Markdown, and clipboard copy | Same |

### Connect Provider

The **Connect Provider** page manages everything model-related in one place:

- **Providers:** add any preset below (or any OpenAI-compatible endpoint), with step-by-step setup guides. The model list is fetched live from the provider, including each model's context window when the provider reports it.
- **Account sign-in (OAuth):** OpenAI, Anthropic, and Google can use your ChatGPT, Claude, or Google plan instead of an API key. NotulAgentic drives the official Codex CLI, Claude Code, or Antigravity CLI installed on your machine, so sign-in and plan usage stay on the route each provider allows.
- **Reasoning effort:** choose `none` to `xhigh` per provider, per workflow, or per routine. When an effort is set, temperature is not sent and extra output tokens are reserved for reasoning.
- **Model per workflow:** assign a provider, model, and effort to each input type (document, data, meeting, chat). The Ready screen preselects it, and each automation routine can pick its own model.
- **Chat & sessions:** saved chat sessions with any connected model, a live context meter (system, skill, attachments, history), manual **Compact**, automatic compaction at 85% of the context window, and History results attachable as context.
- **Skills:** built-in skills (formal minutes, short email, task list, explain simply) plus your own reusable instructions.

### First launch

The app opens immediately while the local engine and n8n start in the background (2 to 4 minutes on the very first launch, about 15 seconds afterwards). A welcome guide lets you choose English or Indonesian for the whole interface and explains, step by step, how to get an LLM working: free cloud tiers, local models, 9Router, or paid APIs.

### Automation Routines (self-hosted)

Routines run locally on your machine via embedded n8n and Engine—no external NotulAgentic server is involved. Your machine must stay powered on and awake (with NotulAgentic open or minimized to the system tray) for scheduled runs to execute. If the machine was off when a run was due, NotulAgentic offers to run or skip missed schedules on next launch. All credentials (IMAP/SMTP app passwords, Telegram bot tokens, LLM keys) are encrypted with OS `safeStorage` and never stored in n8n or plain-text SQLite.

Each active routine is installed in n8n as a schedule (or polling) trigger followed by one step that starts the run in the Engine. The Engine executes the blocks, so a failed or slow LLM call never depends on n8n node timeouts, and the block list is shown as a note on that step in the n8n editor.

![An active routine with its block plan, permission card, and run history](docs/screenshots/automation-active.webp)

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

Free tiers and quotas are set by each provider and can change at any time.

| Provider | Category |
|---|---|
| Ollama, LM Studio | Local |
| 9Router | Router (local or self-hosted) |
| Groq, Google Gemini, OpenRouter, Cerebras, SambaNova, NVIDIA NIM, Hugging Face, GitHub Models | Cloud (free tier available) |
| OpenAI, Anthropic, DeepSeek, Mistral, xAI Grok, Together AI, Fireworks AI, Perplexity, Moonshot Kimi, Alibaba Qwen (DashScope), Zhipu GLM, Cohere | Paid |
| Custom (OpenAI-compatible) | User-defined |

## Installation

Download the installer for your operating system from [GitHub Releases](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest):

| Platform | File | Direct Download |
|---|---|---|
| Windows (x64) | `notulagentic_installer.exe` | [Download for Windows](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest/download/notulagentic_installer.exe) |
| macOS (Apple Silicon) | `NotulAgentic-mac-arm64.dmg` | [Download for macOS (arm64)](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest/download/NotulAgentic-mac-arm64.dmg) |
| macOS (Intel) | `NotulAgentic-mac-x64.dmg` | [Download for macOS (x64)](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest/download/NotulAgentic-mac-x64.dmg) |
| Linux (x64) | `NotulAgentic.AppImage` | [Download for Linux (AppImage)](https://github.com/makhdanramadhan-ui/notulagentic/releases/latest/download/NotulAgentic.AppImage) |

### Platform notes

- **Windows**: Run `notulagentic_installer.exe`, choose the language and the install folder (the installer shows the required space and warns when the drive is too small), then wait for the progress to finish. Everything NotulAgentic needs, including its data (history, settings, n8n workflows) in a `data` subfolder, stays in the chosen folder; data from an older install is moved there on first launch. Because this release is not yet signed with a paid Windows code-signing certificate, Windows SmartScreen may show a warning; choose **More info** then **Run anyway**.
- **macOS**: Open the `.dmg`, drag **NotulAgentic** into Applications. If macOS Gatekeeper blocks the first launch on an unsigned app, run `xattr -cr /Applications/NotulAgentic.app` or right-click → **Open**.
- **Linux**: Make the AppImage executable (`chmod +x NotulAgentic.AppImage`) and run `./NotulAgentic.AppImage`.
- **First launch & updates**: The first launch imports and publishes the bundled n8n workflows, which took 1.5–3.5 minutes on a Windows test machine; a later launch on the same idle machine took 13 seconds. Future releases are detected automatically inside the app with one-click download and install.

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

Run checks, unit tests, and the evaluation runner:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm eval
```

Run the desktop application locally:

```bash
pnpm dev:desktop
```

## Evaluation

Latest measured deterministic baseline report: [eval/reports/2026-11-28-fixtures-deterministic.md](eval/reports/2026-11-28-fixtures-deterministic.md).

| Mode | Valid citations | Data numeric accuracy | Median runtime (fixture set) |
|---|---:|---:|---:|
| Deterministic (offline, no LLM) | 100.0% (23/23) | 100.0% (2/2) | 3 ms (range 1–100 ms) |

Multi-model local and cloud comparison runs (2 local models + 2 cloud models) will be added to `eval/reports/` as models are benchmarked.

## Roadmap

- [x] **M0 — Repository and embedded n8n spike**: public repo and README, Electron launching bundled Node 24 + n8n + hello Engine, CLI workflow import and publish, authenticated webhook round-trip, clean shutdown (verified on Windows; macOS via CI).
- [x] **M1 — Core Engine**: parsers (PDF, DOCX, PPTX, TXT, MD, CSV, XLSX, WhatsApp), deterministic TextRank, entity detection, data statistics, SQLite store, job API with SSE.
- [x] **M2 — Deterministic workflows and core UI**: 4 deterministic n8n workflows, Glassmorphism + Neumorphism design system, core desktop screens, DOCX/Markdown export, real-n8n E2E and axe accessibility checks (0 serious/critical violations).
- [x] **M3 — LLM integration**: OpenAI-compatible client, provider presets, `safeStorage` key handling, prompts, schema/citation/number validation, map-reduce, FR-JOB-07 error handling, onboarding wizard and settings.
- [x] **M4 — Meeting transcription**: `ffmpeg` + `whisper.cpp` runner, SHA-256 verified model catalog, provider `/audio/transcriptions`, `na-meeting-v1` workflow, meeting transcript UI.
- [x] **M5 — Evaluation and polish**: `pnpm eval` runner + deterministic baseline report, `resources/models.json`, side-by-side Compare screen (`S6`), Workflow screen (`S9`).
- [x] **M6 — Release**: GitHub Actions CI on Windows, macOS, and Linux; installers for all three; in-app updates. Pending: code signing, multi-model benchmark table, usability test log, and demo video.
- [x] **M7 — Automation Routines**: block catalog, plan validator, permission card, dry run, n8n deployment, missed-run handling, system tray, and the chat builder.
- [x] **M8 — Connect Provider**: 24 provider presets including 9Router, live model lists, reasoning effort, model per workflow and per routine, chat sessions with context meter, compaction and skills, English/Indonesian UI, non-blocking startup, and a welcome guide.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

NotulAgentic source code is licensed under the [MIT License](LICENSE). The bundled n8n component is distributed unmodified under the n8n Sustainable Use License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
