import React from "react";
import { render } from "ink";
import { BASE_SYSTEM_PROMPT, DEFAULT_MODEL } from "./config.js";
import { DEFAULT_OLLAMA_MODEL } from "../providers/ollama/api.js";
import { type ToolStatus } from "../tools/index.js";
import { App } from "../ui/components/App.js";
import { getProvider } from "../providers/index.js";
import { loadPersona, type Persona } from "./persona.js";
import { ContextManager } from "./context.js";

export type { ToolConfirmAction } from "../providers/types.js";
export type { Persona } from "./persona.js";
export { loadPersona, listPersonas, initAiCliDir, AI_CLI_DIR, PERSONAS_DIR } from "./persona.js";

// ---------------------------------------------------------------------------
// Startup summary (printed before ink takes over stdout)
// ---------------------------------------------------------------------------

function renderBar(pct: number, width: number): string {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function formatTokenCount(tokens: number): string {
  if (tokens >= 10_000) return `~${Math.round(tokens / 1000)}k tok`;
  if (tokens >= 1_000) return `~${(Math.round(tokens / 100) / 10).toFixed(1)}k tok`;
  return `~${tokens} tok`;
}

function printStartupSummary(manager: ContextManager, terminalColumns: number): void {
  const segments = manager.getStartupSegments();
  if (segments.length === 0) return;

  const BAR_WIDTH = 20;
  const maxNameLen = Math.max(...segments.map((s) => s.name.length));

  const rows = segments.map((s) => {
    const name = s.name.padEnd(maxNameLen);
    const bar = renderBar(s.pct, BAR_WIDTH);
    const pct = `${s.pct.toFixed(1)}%`.padStart(6);
    const tok = formatTokenCount(s.tokens);
    return `  ${name}  ${bar}  ${pct}  ${tok}`;
  });

  const maxRowLen = Math.max(...rows.map((r) => r.length));
  // Inner width = content chars between │ and │
  const innerWidth = Math.min(maxRowLen, terminalColumns - 4); // 4 = "│ " + " │"

  const title = "─ context loaded ";
  const topBorder =
    "┌" + title + "─".repeat(Math.max(0, innerWidth + 2 - title.length)) + "┐";
  const bottomBorder = "└" + "─".repeat(innerWidth + 2) + "┘";

  console.log(topBorder);
  for (const row of rows) {
    const content = row.padEnd(innerWidth + 2);
    console.log(`│${content.slice(0, innerWidth + 2)}│`);
  }
  console.log(bottomBorder);
}

// ---------------------------------------------------------------------------
// Core streaming helpers
// ---------------------------------------------------------------------------

/**
 * Provider-agnostic stream wrapper. The caller is responsible for building
 * the system prompt (e.g. via ContextManager.buildSystemPrompt()).
 */
export async function streamResponse(
  messages: { role: string; content: unknown }[],
  model: string,
  system: string,
  provider: string = "ollama",
  onToken?: (token: string, isThinking: boolean) => void,
  onToolCall?: (
    name: string,
    input: Record<string, unknown>,
    result: string,
    status: ToolStatus
  ) => void,
  onToolConfirm?: (
    name: string,
    input: Record<string, unknown>
  ) => Promise<import("../providers/types.js").ToolConfirmAction>,
  onAssistantTurn?: (thought: string, text: string) => void,
  signal?: AbortSignal,
  cwd?: string,
  configDir?: string,
  tempDir?: string
): Promise<import("../providers/types.js").StreamResult> {
  return getProvider(provider).stream(
    messages as Parameters<ReturnType<typeof getProvider>["stream"]>[0],
    model,
    system,
    onToken,
    onToolCall,
    onToolConfirm,
    onAssistantTurn,
    signal,
    cwd,
    configDir,
    tempDir
  );
}

export async function streamInterview(
  messages: { role: string; content: unknown }[],
  model: string,
  systemPrompt: string,
  provider: string,
  onToken?: (token: string, isThinking: boolean) => void,
  signal?: AbortSignal
): Promise<{ text: string; thought: string }> {
  return getProvider(provider).stream(
    messages as Parameters<ReturnType<typeof getProvider>["stream"]>[0],
    model,
    systemPrompt,
    onToken,
    undefined,
    undefined,
    undefined,
    signal
  );
}

// ---------------------------------------------------------------------------
// Top-level entry points
// ---------------------------------------------------------------------------

export async function runChat(opts: {
  model?: string;
  system?: string;
  provider?: string;
  persona?: string;
}): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const persona = opts.persona ? loadPersona(opts.persona) : undefined;

  const contextManager = new ContextManager({ model, persona, customPrompt: opts.system, cwd: process.cwd() });

  printStartupSummary(contextManager, process.stdout.columns ?? 80);

  const { waitUntilExit } = render(
    React.createElement(App, { model, provider, persona, contextManager })
  );
  await waitUntilExit();
}

export async function runAsk(
  prompt: string,
  opts: { model?: string; system?: string; provider?: string; persona?: string }
): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const persona = opts.persona ? loadPersona(opts.persona) : undefined;

  const contextManager = new ContextManager({ model, persona, customPrompt: opts.system, cwd: process.cwd() });
  const system = contextManager.buildSystemPrompt();

  process.stdout.write("AI: ");
  await streamResponse(
    [{ role: "user", content: prompt }],
    model,
    system,
    provider,
    undefined,
    (name, _input, result, status) => {
      const icon =
        status === "success" ? "🟢" : status === "denied" ? "❌" : status === "error" ? "🔴" : "⚙";
      process.stdout.write(`\n[tool: ${icon} ${name}] ${result}\n\nAI: `);
    },
  );
}
