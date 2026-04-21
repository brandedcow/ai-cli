import { streamOllama, type OllamaMessage } from "./api.js";
import { toOllamaTools, TOOLS } from "../../tools/index.js";
import { MAX_LOOP_ITERATIONS } from "../../core/config.js";
import { runToolCalls, type PendingToolCall } from "../../tools/runner.js";
import type { Provider, ProviderMessage, StreamResult, ToolConfirmAction } from "../types.js";
import type { ToolStatus } from "../../tools/index.js";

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
    ) => Promise<ToolConfirmAction>
  ): Promise<StreamResult> {
    let currentMessages = [...messages] as unknown as OllamaMessage[];
    let finalText = "";
    let finalThought = "";
    let discussMsg: string | null = null;
    let iterations = 0;

    for (;;) {
      if (++iterations > MAX_LOOP_ITERATIONS) break;

      const { text, thinking, toolCalls } = await streamOllama(
        currentMessages,
        model,
        system,
        toOllamaTools(TOOLS),
        onToken
      );

      finalText += text;
      finalThought += thinking;

      if (toolCalls.length === 0) {
        if (discussMsg) {
          currentMessages.push({ role: "user", content: discussMsg });
          discussMsg = null;
          continue;
        }
        break;
      }

      currentMessages.push({ role: "assistant", content: text, tool_calls: toolCalls });

      const pendingCalls: PendingToolCall[] = toolCalls.map((tc) => ({
        id: tc.id,
        name: tc.function.name,
        input: tc.function.arguments,
      }));

      const { results, userTexts, discussMsg: msg } = await runToolCalls(
        pendingCalls,
        onToolCall,
        onToolConfirm
      );
      discussMsg = msg;

      for (const r of results) {
        currentMessages.push({ role: "tool", tool_call_id: r.id, content: r.content });
      }
      for (const t of userTexts) {
        currentMessages.push({ role: "user", content: t });
      }
    }

    return { text: finalText, thought: finalThought };
  }
}
