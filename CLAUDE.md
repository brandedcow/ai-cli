# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Run in dev (no build needed)
npm run dev -- chat
npm run dev -- ask "your question"

# Build to dist/
npm run build

# Run built output
npm start
```

No test runner or linter is configured.

## CLI Usage

```bash
# Interactive chat (defaults to ollama/gemma4:26b)
ai chat
ai chat -p anthropic -m claude-opus-4-6

# One-shot question
ai ask "What is 2+2"
ai ask -p anthropic "Explain monads"

# Flags: -m <model>, -s <system prompt>, -p <provider: anthropic|ollama>
```

Requires `ANTHROPIC_API_KEY` in `.env` for Anthropic provider. Ollama defaults to `http://localhost:11434` (override with `OLLAMA_HOST`).

## Architecture

Entry point `src/index.ts` uses **Commander** to route to two functions in `src/chat.ts`:

- `runChat()` — renders the **Ink** React UI (`src/ui/App.tsx`) for interactive sessions
- `runAsk()` — streams directly to stdout for one-shot queries

Both call `streamResponse()` in `src/chat.ts`, which dispatches to either:
- **Anthropic** path via `src/client.ts` (lazy singleton) using `@anthropic-ai/sdk` streaming with ephemeral cache on the system prompt
- **Ollama** path via `src/ollama.ts` using raw `fetch` to `/api/chat` with NDJSON stream parsing

The Ink UI (`src/ui/`) uses `<Static>` for completed messages (so they don't re-render) and a separate `StreamingMessage` component for the in-progress response. A `messagesRef` keeps the conversation history in sync across async callbacks without stale closure issues.

**`src/tools.ts`** defines 10 system-level tools (`shell_exec`, `file_manager`, `proc_monitor`, `sys_telemetry`, `net_tool`, `svc_control`, `pkg_manager`, `perm_admin`, `cron_manager`, `log_streamer`) with both Anthropic and Ollama format exports (`TOOLS` and `toOllamaTools()`). These are **not yet wired into the chat loop** — the next step is integrating tool-use into `streamResponse()`.

## Key Constants (`src/config.ts`)

- `DEFAULT_MODEL` = `claude-opus-4-6`
- `DEFAULT_OLLAMA_MODEL` = `gemma4:26b` (defined in `src/ollama.ts`)
- `MAX_TOKENS` = `64000`
- Default provider in `runChat`/`runAsk` is `"ollama"` (not anthropic)

## Module System

Pure ESM (`"type": "module"`). All internal imports must use `.js` extensions even for `.ts` source files (TypeScript `bundler` module resolution). JSX uses `react-jsx` transform — no need to import React in scope, but it must be listed as a dependency.
