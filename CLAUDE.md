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
| `config.ts` | Constants (`DEFAULT_MODEL`, `MAX_TOKENS`, `MAX_LOOP_ITERATIONS`, `MODEL_CONTEXT_WINDOWS`) and `buildSystemPrompt()` |
| `context.ts` | `ContextManager` class — owns segment toggle state, token estimation (char/4), `buildSystemPrompt()`, `getUsage()`, `trimHistory()` |
| `persona.ts` | YAML personas in `~/.ai-cli/personas/` — create/edit/persist with history and LLM interview mode |
| `skills.ts` | Markdown skill prompts in `~/.ai-cli/skills/` — injected into system prompt |
| `resource_manager.ts` | Generic `ResourceManager<T>` base class for file-backed resources (personas, skills) — handles CRUD, YAML frontmatter parsing, atomic writes |
| `commands.ts` | Slash command definitions (`/help`, `/clear`, `/model`, `/persona`, `/skill`, `/context`, `/tools`, `/exit`) |
| `runner.ts` | `runAgentLoop<TMsg, TState>()` — generic agentic loop shared by all providers; iterates `singleTurn` → `addAssistantTurn` → tool execution → `addToolResults` until no tool calls remain or `MAX_LOOP_ITERATIONS` (32) is hit |
| `policy.ts` | `evaluateTool(toolName, mode, policies, personaPolicyName?)` — returns approve/block/undefined (prompt user). `loadPolicies(configDir, cwd)` merges `~/.ai-cli/policies.json` + `./.ai-cli/policies.json`. `PLAN_ALLOWED_TOOLS` is a hard allowlist; `AUTO_BLOCKED_TOOLS` are destructive tools that still prompt in auto mode. Policy format: `{ [policyName]: { defaultAction: "allow"\|"deny", allow?: string[], deny?: string[] } }` |
| `memory.ts` | `loadMemories(cwd)` reads all `.md` files from `.ai-cli/memory/` and injects them into the system prompt under a `# MEMORY` heading |
| `repo_map.ts` | Tree-sitter-based repo map for TS/JS/JSX/TSX — extracts symbol outlines for context injection |

### Providers (`src/providers/`)

`getProvider(name)` in `index.ts` returns Anthropic or Ollama, both implementing the `Provider` interface (`stream()` method). Providers handle their own agentic loops — text/thinking/tool_use blocks, `onToolConfirm` callback, and `onToken` streaming callback. Ollama uses a local HTTP client (`ollama/api.ts`).

To add a provider: implement `Provider` and call `registerProvider(name, instance)` from `src/providers/index.ts`.

### Tools (`src/tools/`)

Built-in tools in `handlers/` (22 total): `run_shell_command`, `read_file`, `write_file`, `replace`, `list_directory`, `grep_search`, `glob`, `web_fetch`, `git_reader`, `run_checks`, `ask_user`, `enter_plan_mode`, `activate_skill`, `save_memory`, `proc_monitor`, `sys_telemetry`, `net_tool`, `svc_control`, `pkg_manager`, `perm_admin`, `cron_manager`, `log_streamer`. Definitions live as JSON Schema alongside each handler; `registry.ts` maps names to executors.

`run_checks` auto-detects `typecheck`/`build`/`test` scripts from `package.json` if no commands provided; stops at first failure and returns truncated output (100-line cap).

To add a tool: export a `ToolProvider` from a new handler file, then re-export it from `handlers/index.ts`. The registry auto-discovers via `isToolProvider()`.

```typescript
export const myTool: ToolProvider = {
  definition: { name, description, input_schema },
  execute: async (context: ToolContext, input: ToolInput): Promise<ToolResult> => { ... }
};
```

Key safety rules:
- `isSafePath()` in `utils/paths.ts` — allows writes only to cwd, `~/.ai-cli/`, or OS temp dir
- Shell timeout defaults to 15s (`execute.ts`)
- File writes use `writeAtomicSync()` from `utils/fs.ts`

`src/tools/runner.ts` owns the confirm→execute→result loop. Users can `allow`, decline, or `discuss` each tool call before execution.

### UI (`src/ui/`)

React/ink terminal UI. `App.tsx` composes state from domain hooks and delegates rendering to `EventRenderer.tsx` (renders the `AppEvent` union) and sub-components: `Message.tsx`, `ToolCall.tsx`, `ConfirmBar.tsx`, `FileWriteConfirmBar.tsx`, `OutputPanel.tsx`, `InputBar.tsx`, `ContextMenu.tsx`, `ActiveToolOverlay.tsx`, `ChatScrollRegion.tsx`.

Key hooks in `hooks/`:
- `useChatManager` — owns `AppEvent[]`, streaming state, `llmMessages`, abort/cancel, `startTurn()`/`cancelTurn()`
- `useToolCoordinator` — bridges provider's `onToolConfirm` callback to React state via a `Promise` resolve ref; calls `evaluateTool()` from `policy.ts` before showing UI; tracks session-trusted tool calls (keyed by name + sorted input) to skip future prompts
- `usePersonaLifecycle` — persona load/switch/remove and LLM interview state machine
- `useSkillLifecycle` — skill list, LLM-driven skill generation, refresh
- `useSkillsPanel` — open/close state + navigation for the skills selection panel
- Menu hooks: `usePicker`, `useSlashMenu`, `usePersonaMenu`, `useSkillMenu`, `usePersonaSubcommandMenu`, `useContextMenu`, `useFileMenu`

`App.tsx` holds `ContextManager` in a `useRef` and `contextUsage: ContextUsage` in `useState`. Usage refreshes when `isLoading` flips false (turn boundary) or on segment toggle. `InfoBar` renders a scalable usage bar (left) + model/persona (right). `/context` opens `ContextMenu` for segment toggles and history trimming. `PickerUI.tsx` is a shared generic picker component used by multiple menus; `MenuPicker.tsx` is a generic windowed list picker (used by skills and other menus); `ConfirmationItem.tsx` is a shared styled confirmation row. `FileMenu.tsx` + `useFileMenu` hook implement `@`-triggered fuzzy file picker — typing `@` in the input scans cwd via `scanFiles()` and shows a filterable list. `SkillsPanel.tsx` displays the skill list with name/description/source columns.

### Types

`AppEvent` union (user/thinking/assistant/tool_call/confirmation/context_trim) lives in `src/types/events.ts`. `AppMode` (`"normal" | "plan" | "auto"`) and `AppProps` live in `src/ui/types.ts`.

Modes:
- **plan**: only `PLAN_ALLOWED_TOOLS` are permitted (hard block via `evaluateTool`); last assistant response auto-saves to `.ai-cli/plans/`
- **auto**: `AUTO_BLOCKED_TOOLS` (destructive tools) still prompt the user; all others auto-approve. If mode switches to auto while a prompt is pending, `useToolCoordinator` re-evaluates and resolves automatically.

### Data Flow

User input → `App.tsx` → provider `stream()` → text/thinking/tool_use events → `onToolConfirm` callback → user confirmation dialog → `registry.executeTool()` → result fed back to provider → loop continues until done.

### Utils (`src/utils/`)

- `paths.ts` — `isSafePath()` for write-path validation
- `fs.ts` — `writeAtomicSync()` for crash-safe file writes
- `files.ts` — `scanFiles(cwd)` walks the directory tree (skips `node_modules`, `.git`, binaries, files >100 KB) and returns `FileEntry[]`; `inferLanguage(filePath)` maps extension → language string for syntax highlighting

### Skills & Personas

Both load from two locations: global (`~/.ai-cli/<type>/`) and local (`./.ai-cli/<type>/`). Local shadows global on name conflict. `listSkillsWithSource()` returns a source tag per entry. Both types use markdown files with YAML frontmatter parsed by `ResourceManager`.

### Testing

Tests live in `src/__tests__/` mirroring the source tree, plus `integration/` for end-to-end scenarios.

- **UI tests**: Use `ink-testing-library` — `render(<Component />)`, `stdin.write(key)`, `lastFrame()` for snapshot, `waitForFrame(fn)` to poll for a condition
- **Core/provider mocking**: `vi.mock('../../core/chat.js')` then `vi.mocked(fn)` to cast for assertions
- **Integration tests**: `SimulatorProvider` (`src/__tests__/helpers/SimulatorProvider.ts`) takes a script of static responses or logic functions, implements `Provider`, and delegates to `runAgentLoop` — use it via `registerProvider` for end-to-end tool chaining tests

## Environment

Default provider is **ollama** (local, no key needed). Pass `--provider anthropic` to use the Anthropic API, which requires `ANTHROPIC_API_KEY`. Use `.env` file at project root (loaded via `dotenv`).
