# Contributing to NotulAgentic

Thank you for your interest in contributing.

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

## Guidelines

- Do not commit API keys, tokens, or real private user data.
- Keep commits small and descriptive.
- Preserve core product guarantees: numbers are computed by code, every point cites its source, no silent fallback when an LLM fails, and no telemetry.
