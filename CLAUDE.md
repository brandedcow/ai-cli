# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Run CLI in dev mode (tsx)
npm run build        # Compile TypeScript → dist/
npm run start        # Run compiled dist/index.js
npm run test         # Run unit tests (vitest)
npm run test:watch   # Tests in watch mode
npm run test:coverage # Tests with coverage report
```

Single test file: `npx vitest run src/__tests__/<file>.test.ts`

Coverage thresholds: 72% statements, 67% branches, 68% functions, 75% lines.

## Architecture

**Entry point:** `src/index.ts` — `commander` CLI with two commands: `chat` (interactive) and `ask` (one-shot). Reads `--model`, `--system`, `--provider`, `--persona` options.

### Core (`src/core/`)

| File | Responsibility |
|------|---------------|
| `chat.ts` | Top-level orchestration: `runChat()` renders ink App, `runAsk()` runs one-shot, `streamResponse()` is provider-agnostic |
| `client.ts` | Singleton Anthropic client (lazy, reads `ANTHROPIC_API_KEY`) |
| `config.ts` | Constants (`DEFAULT_MODEL = "claude-opus-4-6"`, `MAX_TOKENS = 64000`, `MAX_LOOP_ITERATIONS = 50`) and `buildSystemPrompt()` |
| `persona.ts` | YAML personas in `~/.ai-cli/personas/` — create/edit/persist with history and LLM interview mode |
| `skills.ts` | Markdown skill prompts in `~/.ai-cli/skills/` — injected into system prompt |
| `commands.ts` | Slash command definitions (`/help`, `/clear`, `/model`, `/persona`, `/skill`, `/tools`, `/exit`) |

### Providers (`src/providers/`)

`getProvider(name)` in `index.ts` returns Anthropic or Ollama, both implementing the `Provider` interface (`stream()` method). Providers handle their own agentic loops — text/thinking/tool_use blocks, `onToolConfirm` callback, and `onToken` streaming callback. Ollama uses a local HTTP client (`ollama/api.ts`).

### Tools (`src/tools/`)

Five built-in tools: `shell_exec`, `file_manager`, `proc_monitor`, `sys_telemetry`, `net_tool`. Defined as JSON Schema in `definitions.ts`, executed in `execute.ts`.

Key safety rules in `execute.ts`:
- `isSafePath()` blocks writes outside cwd
- Shell timeout defaults to 15s
- File writes use `writeAtomicSync()`

`runner.ts` owns the confirm→execute→result loop. Users can `allow`, decline, or `discuss` each tool call before execution.

### UI (`src/ui/`)

React/ink terminal UI. `App.tsx` owns all state: chat history, streaming text, tool call confirmations, persona/skill menus, slash command menu. Streaming content (text + thinking blocks) renders in real-time. Key sub-components: `Message.tsx`, `ToolCall.tsx`, `ConfirmBar.tsx`, `FileWriteConfirmBar.tsx`. Custom hooks in `hooks/` handle menu navigation (`usePicker`, `useSlashMenu`, `usePersonaMenu`, `useSkillMenu`).

### Data Flow

User input → `App.tsx` → provider `stream()` → text/thinking/tool_use events → `onToolConfirm` callback → user confirmation dialog → `executeTool()` → result fed back to provider → loop continues until done.

## Environment

Requires `ANTHROPIC_API_KEY` env var for Anthropic provider. Ollama runs locally with no key. Use `.env` file at project root (loaded via `dotenv`).
