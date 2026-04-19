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

# Tests
npm test                  # run all tests once
npm run test:watch        # watch mode
npm run test:coverage     # coverage report

# Run a single test file
npx vitest run src/__tests__/chat.test.ts
```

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

### Tool execution flow

`src/tools.ts` defines 10 system-level tools (`shell_exec`, `file_manager`, `proc_monitor`, `sys_telemetry`, `net_tool`, `svc_control`, `pkg_manager`, `perm_admin`, `cron_manager`, `log_streamer`). Tools are wired into both `streamAnthropicWithTools` and `streamOllamaWithTools` in `src/chat.ts`.

Both provider paths share the same confirmation pattern:
1. Model returns `stop_reason: "tool_use"` (Anthropic) or `tool_calls` in message (Ollama)
2. `onToolConfirm` callback suspends execution via a `Promise` resolved by user input
3. User chooses allow / decline / question/discuss
4. `executeTool()` is called (or skipped), result appended to messages, loop continues

`ToolConfirmAction` type in `src/chat.ts` describes the three possible confirm outcomes.

### Ink UI (`src/ui/`)

- `App.tsx` — root component; owns all state: `items` (completed conversation items), `streamingContent/Thought` (live stream), `pendingConfirm` (tool approval gate)
- `messagesRef` — ref kept in sync with state so async streaming callbacks see current history without stale closures
- `<Static>` wraps completed items (messages, tool calls, confirmations) so they never re-render; only the active streaming message and action bar update
- `ActionBar.tsx` — switches between `FileWriteConfirmBar` (file_manager write ops), `ConfirmBar` (all other tool confirms), and `InputBar` (normal input)
- `ConfirmBar.tsx` / `FileWriteConfirmBar.tsx` — resolve the pending `Promise` via `handleConfirm`
- `ConfirmationItem.tsx` — renders completed confirm decisions into `<Static>` history

### Slash command system

- `slashCommands.ts` — defines `ALL_COMMANDS`: `/help`, `/clear`, `/model`, `/exit`
- `useSlashMenu.ts` — hook managing menu open/close state, filtering, and selected index
- `SlashCommandMenu.tsx` — rendered below `ActionBar` when menu is open; arrow keys + Tab/Enter to select
- Typing `/` in `InputBar` opens the menu; `Escape` closes it; `Tab` completes; `Enter` executes

### Key constants (`src/config.ts`)

- `DEFAULT_MODEL` = `claude-opus-4-6`
- `DEFAULT_OLLAMA_MODEL` = `gemma4:26b` (in `src/ollama.ts`)
- `MAX_TOKENS` = `64000`
- Default provider = `"ollama"` (both `runChat` and `runAsk`)
- `buildSystemPrompt()` appends `getToolsSummary()` to whatever system prompt is passed in

## Module System

Pure ESM (`"type": "module"`). All internal imports must use `.js` extensions even for `.ts` source files (TypeScript `bundler` module resolution). JSX uses `react-jsx` transform — no need to import React in every file, but `react` must remain a listed dependency.

## Testing

Uses **vitest**. Tests live in `src/__tests__/`. The Anthropic client, Ollama streamer, and tool executor are all vi-mocked at the module level — tests never hit real APIs or shell. `setSh()` and `setIsMac()` exports in `src/tools.ts` allow overriding internals in unit tests.
