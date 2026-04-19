import React from "react";
import { render } from "ink";
import { BASE_SYSTEM_PROMPT, buildSystemPrompt, DEFAULT_MODEL } from "./config.js";
import { DEFAULT_OLLAMA_MODEL } from "./ollama.js";
import { type ToolStatus } from "./tools.js";
import { App } from "./ui/App.js";
import { getProvider } from "./providers/index.js";

export type { ToolConfirmAction } from "./providers/types.js";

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
  ) => Promise<import("./providers/types.js").ToolConfirmAction>
): Promise<{ text: string; thought: string }> {
  const finalSystem = buildSystemPrompt(system);
  return getProvider(provider).stream(
    messages as Parameters<ReturnType<typeof getProvider>["stream"]>[0],
    model,
    finalSystem,
    onToken,
    onToolCall,
    onToolConfirm
  );
}

export async function runChat(opts: {
  model?: string;
  system?: string;
  provider?: string;
}): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const system = opts.system ?? BASE_SYSTEM_PROMPT;

  const { waitUntilExit } = render(
    React.createElement(App, { model, provider, system })
  );
  await waitUntilExit();
}

export async function runAsk(
  prompt: string,
  opts: { model?: string; system?: string; provider?: string }
): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const system = opts.system ?? BASE_SYSTEM_PROMPT;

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
    }
  );
}
