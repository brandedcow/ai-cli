import Anthropic from "@anthropic-ai/sdk";
import { getClient } from "../../core/client.js";
import { TOOLS } from "../../tools/index.js";
import { MAX_TOKENS, MAX_LOOP_ITERATIONS } from "../../core/config.js";
import { runToolCalls, type PendingToolCall } from "../../tools/runner.js";
import type { Provider, ProviderMessage, StreamResult, ToolConfirmAction } from "../types.js";
import type { ToolStatus } from "../../tools/index.js";

type Block =
  | { type: "text"; text: string }
  | { type: "thinking"; thinking: string; signature?: string }
  | { type: "tool_use"; id: string; name: string; inputJson: string };

export class AnthropicProvider implements Provider {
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
    signal?: AbortSignal
  ): Promise<StreamResult> {
    const client = getClient();
    let currentMessages = [...messages] as Anthropic.MessageParam[];
    let finalText = "";
    let finalThought = "";
    let discussMsg: string | null = null;
    let iterations = 0;

    for (;;) {
      if (++iterations > MAX_LOOP_ITERATIONS) break;

      const blocks: Block[] = [];
      let stopReason = "";
      let iterText = "";
      let iterThought = "";

      const stream = client.messages.stream({
        model,
        max_tokens: MAX_TOKENS,
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages: currentMessages,
      }, { signal });

      try { for await (const event of stream) {
        if (event.type === "content_block_start") {
          const cb = event.content_block;
          if (cb.type === "text") {
            blocks[event.index] = { type: "text", text: "" };
          } else if (cb.type === "thinking") {
            blocks[event.index] = { type: "thinking", thinking: "", signature: cb.signature };
          } else if (cb.type === "tool_use") {
            blocks[event.index] = { type: "tool_use", id: cb.id, name: cb.name, inputJson: "" };
          }
        } else if (event.type === "content_block_delta") {
          const block = blocks[event.index];
          if (!block) continue;
          if (event.delta.type === "text_delta" && block.type === "text") {
            block.text += event.delta.text;
            iterText += event.delta.text;
            onToken ? onToken(event.delta.text, false) : process.stdout.write(event.delta.text);
          } else if (event.delta.type === "thinking_delta" && block.type === "thinking") {
            block.thinking += event.delta.thinking;
            iterThought += event.delta.thinking;
            onToken ? onToken(event.delta.thinking, true) : process.stdout.write(event.delta.thinking);
          } else if (event.delta.type === "input_json_delta" && block.type === "tool_use") {
            block.inputJson += event.delta.partial_json;
          }
        } else if (event.type === "message_delta") {
          stopReason = event.delta.stop_reason ?? "";
        }
      } } catch (err) {
        if ((err as Error)?.name === "AbortError") break;
        throw err;
      }

      if (signal?.aborted) break;

      if (stopReason !== "tool_use") {
        if (!onToken) process.stdout.write("\n");
        finalText = iterText;
        finalThought = iterThought;
        break;
      }

      // Notify the UI that this intermediate turn's thinking+text is complete, before tools run.
      onAssistantTurn?.(iterThought, iterText);

      // Build assistant message preserving all content blocks
      const assistantContent = blocks
        .filter((b): b is Block => b != null)
        .map((b) => {
          if (b.type === "text") return { type: "text" as const, text: b.text };
          if (b.type === "thinking") {
            const block: Anthropic.Messages.ThinkingBlockParam = {
              type: "thinking",
              thinking: b.thinking,
              signature: b.signature!,
            };
            return block;
          }
          return {
            type: "tool_use" as const,
            id: b.id,
            name: b.name,
            input: JSON.parse(b.inputJson || "{}") as Record<string, unknown>,
          };
        });

      currentMessages = [...currentMessages, { role: "assistant", content: assistantContent }];

      const toolCalls: PendingToolCall[] = blocks
        .filter((b): b is Extract<Block, { type: "tool_use" }> => b?.type === "tool_use")
        .map((b) => ({
          id: b.id,
          name: b.name,
          input: JSON.parse(b.inputJson || "{}") as Record<string, unknown>,
        }));

      const { results, userTexts, discussMsg: msg, cancelRequested } = await runToolCalls(
        toolCalls,
        onToolCall,
        onToolConfirm
      );
      discussMsg = msg;

      if (cancelRequested || discussMsg) {
        break;
      }

      const toolResults: Anthropic.Messages.ToolResultBlockParam[] = results.map((r) => ({
        type: "tool_result",
        tool_use_id: r.id,
        content: r.content,
        is_error: r.isError,
      }));

      const textBlocks: Anthropic.Messages.TextBlockParam[] = userTexts.map((t) => ({
        type: "text",
        text: t,
      }));

      currentMessages = [
        ...currentMessages,
        { role: "user", content: [...toolResults, ...textBlocks] },
      ];
    }

    return { text: finalText, thought: finalThought, messages: currentMessages as unknown as ProviderMessage[] };
  }
}
