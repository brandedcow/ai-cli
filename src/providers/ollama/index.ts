import { streamOllama, toOllamaTools, type OllamaMessage } from "./api.js";
import { registry } from "../../tools/index.js";
import { runAgentLoop } from "../../core/runner.js";
import type { Provider, ProviderMessage, StreamResult, ToolConfirmAction } from "../types.js";
import type { ToolStatus } from "../../tools/index.js";
import type { PendingToolCall } from "../../tools/runner.js";

export class OllamaProvider implements Provider {
  async stream(
    messages: ProviderMessage[],
    model: string,
    system: string,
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
    ) => Promise<ToolConfirmAction>,
    onAssistantTurn?: (thought: string, text: string) => void,
    signal?: AbortSignal,
    cwd?: string,
    configDir?: string,
    tempDir?: string
  ): Promise<StreamResult> {
    return runAgentLoop<OllamaMessage>(
      messages as unknown as OllamaMessage[],
      async (msgs) => {
        const { text, thinking, toolCalls } = await streamOllama(
          msgs,
          model,
          system,
          toOllamaTools(registry.getAllDefinitions()),
          onToken,
          signal
        );

        const pendingCalls: PendingToolCall[] = toolCalls.map((tc) => ({
          id: tc.id,
          name: tc.function.name,
          input: tc.function.arguments,
        }));

        return { text, thought: thinking, toolCalls: pendingCalls, state: toolCalls };
      },
      (msgs, text, thought, toolCalls, rawOllamaToolCalls) => {
        return [...msgs, { role: "assistant", content: text, tool_calls: rawOllamaToolCalls }];
      },
      (msgs, results, userTexts) => {
        const next = [...msgs];
        for (const r of results) {
          next.push({ role: "tool", tool_call_id: r.id, content: r.content });
        }
        for (const t of userTexts) {
          next.push({ role: "user", content: t });
        }
        return next;
      },
      { onToken, onToolCall, onToolConfirm, onAssistantTurn, signal, cwd, configDir, tempDir }
    ) as Promise<StreamResult>;
  }
}
