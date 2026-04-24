import React from "react";
import { render } from "ink";
import { BASE_SYSTEM_PROMPT, buildSystemPrompt, DEFAULT_MODEL } from "./config.js";
import { DEFAULT_OLLAMA_MODEL } from "../providers/ollama/api.js";
import { type ToolStatus } from "../tools/index.js";
import { App } from "../ui/components/App.js";
import { getProvider } from "../providers/index.js";
import { loadPersona, type Persona } from "./persona.js";

export type { ToolConfirmAction } from "../providers/types.js";
export type { Persona } from "./persona.js";
export { loadPersona, listPersonas, initAiCliDir, AI_CLI_DIR, PERSONAS_DIR } from "./persona.js";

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
  persona?: Persona,
  onAssistantTurn?: (thought: string, text: string) => void
): Promise<import("../providers/types.js").StreamResult> {
  const finalSystem = buildSystemPrompt(system, persona);
  return getProvider(provider).stream(
    messages as Parameters<ReturnType<typeof getProvider>["stream"]>[0],
    model,
    finalSystem,
    onToken,
    onToolCall,
    onToolConfirm,
    onAssistantTurn
  );
}

export async function streamInterview(
  messages: { role: string; content: unknown }[],
  model: string,
  systemPrompt: string,
  provider: string,
  onToken?: (token: string, isThinking: boolean) => void,
): Promise<{ text: string; thought: string }> {
  return getProvider(provider).stream(
    messages as Parameters<ReturnType<typeof getProvider>["stream"]>[0],
    model,
    systemPrompt,
    onToken,
    undefined,
    undefined,
  );
}

export async function runChat(opts: {
  model?: string;
  system?: string;
  provider?: string;
  persona?: string;
}): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const system = opts.system ?? BASE_SYSTEM_PROMPT;
  const persona = opts.persona ? loadPersona(opts.persona) : undefined;

  const { waitUntilExit } = render(
    React.createElement(App, { model, provider, system, persona })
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
  const system = opts.system ?? BASE_SYSTEM_PROMPT;
  const persona = opts.persona ? loadPersona(opts.persona) : undefined;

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
    undefined,
    persona
  );
}
