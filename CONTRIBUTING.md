# Contributing to NotulAgentic

Thank you for your interest in contributing.

## Source of Truth

- Product requirements: [docs/PRD.md](docs/PRD.md)
- Technical decisions and verification logs: [docs/DECISIONS.md](docs/DECISIONS.md)
- Current progress: [PROGRESS.md](PROGRESS.md)

## Development Setup

Prerequisites: Node.js 24.15.0+, pnpm 10+, Git.

```bash
pnpm install
pnpm setup:runtime
pnpm build
```

## Checks Before Opening a Pull Request

Every code change must pass:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

## Rules

- Do not commit API keys, tokens, or real private user data.
- Keep commits small and descriptive.
- Do not violate the product principles in `docs/PRD.md` §3 (numbers computed by code, every point cites its source, no silent fallback when an LLM fails, no telemetry).
