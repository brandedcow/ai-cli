import React from "react";
import Anthropic from "@anthropic-ai/sdk";
import { render } from "ink";
import { getClient } from "./client.js";
import { BASE_SYSTEM_PROMPT, buildSystemPrompt, MAX_TOKENS, MAX_LOOP_ITERATIONS, DEFAULT_MODEL } from "./config.js";
import { streamOllama, DEFAULT_OLLAMA_MODEL } from "./ollama.js";
import { TOOLS, executeTool, toOllamaTools, type ToolStatus } from "./tools.js";
import { App } from "./ui/App.js";

type Message = Anthropic.MessageParam;

export type ToolConfirmAction =
  | { action: "allow"; text?: string }
  | { action: "discuss" };

export async function streamResponse(
  messages: Message[],
  model: string,
  system: string,
  provider: string = "anthropic",
  onToken?: (token: string, isThinking: boolean) => void,
  onToolCall?: (
    name: string,
    input: Record<string, unknown>,
    result: string,
    status: ToolStatus
  ) => void,
  onToolConfirm?: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
): Promise<{ text: string; thought: string }> {
  const finalSystem = buildSystemPrompt(system);

  if (provider === "ollama") {
    return streamOllamaWithTools(
      messages as { role: string; content: string }[],
      model,
      finalSystem,
      onToken,
      onToolCall,
      onToolConfirm
    );
  }
  return streamAnthropicWithTools(messages, model, finalSystem, onToken, onToolCall, onToolConfirm);
}

async function streamAnthropicWithTools(
  messages: Message[],
  model: string,
  system: string,
  onToken?: (token: string, isThinking: boolean) => void,
  onToolCall?: (
    name: string,
    input: Record<string, unknown>,
    result: string,
    status: ToolStatus
  ) => void,
  onToolConfirm?: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
): Promise<{ text: string; thought: string }> {
  const client = getClient();
  let currentMessages = [...messages];
  let finalText = "";
  let finalThought = "";
  let discussMsg: string | null = null;
  let iterations = 0;

  for (;;) {
    if (++iterations > MAX_LOOP_ITERATIONS) break;
    type Block =
      | { type: "text"; text: string }
      | { type: "thinking"; thinking: string; signature?: string }
      | { type: "tool_use"; id: string; name: string; inputJson: string };

    const blocks: Block[] = [];
    let stopReason = "";

    const stream = client.messages.stream({
      model,
      max_tokens: MAX_TOKENS,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages: currentMessages,
    });

    for await (const event of stream) {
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
          finalText += event.delta.text;
          if (onToken) onToken(event.delta.text, false);
          else process.stdout.write(event.delta.text);
        } else if (event.delta.type === "thinking_delta" && block.type === "thinking") {
          block.thinking += event.delta.thinking;
          finalThought += event.delta.thinking;
          if (onToken) onToken(event.delta.thinking, true);
          else process.stdout.write(event.delta.thinking);
        } else if (event.delta.type === "input_json_delta" && block.type === "tool_use") {
          block.inputJson += event.delta.partial_json;
        }
      } else if (event.type === "message_delta") {
        stopReason = event.delta.stop_reason ?? "";
      }
    }

    if (stopReason !== "tool_use") {
      if (discussMsg) {
        // Inject framing as a fresh user turn now that the LLM has responded to the tool_result
        currentMessages = [...currentMessages, { role: "user", content: discussMsg }];
        discussMsg = null;
        continue;
      }
      if (!onToken) process.stdout.write("\n");
      break;
    }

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

    // Execute each tool, notify caller, collect results
    const toolResults: Array<Anthropic.Messages.ToolResultBlockParam> = [];
    const userTextBlocks: Array<Anthropic.Messages.TextBlockParam> = [];
    let discussIdx = -1;
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (block?.type === "tool_use") {
        const input = JSON.parse(block.inputJson || "{}") as Record<string, unknown>;
        const confirmed = onToolConfirm ? await onToolConfirm(block.name, input) : { action: "allow" as const };
        let ok: boolean;
        let result: string;
        if (confirmed.action === "allow") {
          ({ ok, result } = executeTool(block.name, input));
        } else {
          ok = false;
          result = "[tool execution paused — user wants to discuss]";
        }
        const status = confirmed.action !== "allow" ? "denied" : ok ? "success" : "error";
        onToolCall?.(block.name, input, result, status);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: result,
          is_error: confirmed.action !== "allow" || !ok,
        });
        if (confirmed.action === "discuss") {
          discussMsg = `The user wants to discuss the proposed \`${block.name}\` tool call before deciding.`;
          discussIdx = i;
          break;
        }
        if (confirmed.action === "allow" && confirmed.text) {
          userTextBlocks.push({ type: "text", text: `User: ${confirmed.text}` });
        }
      }
    }
    // Anthropic requires a tool_result for every tool_use block. Add placeholders for any
    // tools that were skipped because an earlier tool triggered a "discuss" break.
    if (discussIdx !== -1) {
      for (let i = discussIdx + 1; i < blocks.length; i++) {
        const block = blocks[i];
        if (block?.type === "tool_use") {
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: "[tool not executed — a prior tool is under discussion]",
            is_error: true,
          });
        }
      }
    }

    const userContent: Array<Anthropic.Messages.ToolResultBlockParam | Anthropic.Messages.TextBlockParam> = [
      ...toolResults,
      ...userTextBlocks,
    ];
    currentMessages = [...currentMessages, { role: "user", content: userContent }];
  }

  return { text: finalText, thought: finalThought };
}

async function streamOllamaWithTools(
  messages: { role: string; content: string }[],
  model: string,
  system: string,
  onToken?: (token: string, isThinking: boolean) => void,
  onToolCall?: (
    name: string,
    input: Record<string, unknown>,
    result: string,
    status: ToolStatus
  ) => void,
  onToolConfirm?: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
): Promise<{ text: string; thought: string }> {
  let currentMessages = [...messages] as any[];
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

    // Add assistant's tool call to history
    currentMessages.push({
      role: "assistant",
      content: text,
      tool_calls: toolCalls,
    });

    // Execute each tool and add results to history with ID
    let discussTcIdx = -1;
    for (let i = 0; i < toolCalls.length; i++) {
      const tc = toolCalls[i];
      const { name, arguments: args } = tc.function;
      const confirmed = onToolConfirm ? await onToolConfirm(name, args) : { action: "allow" as const };
      let ok: boolean;
      let result: string;
      if (confirmed.action === "allow") {
        ({ ok, result } = executeTool(name, args));
      } else {
        ok = false;
        result = "[tool execution paused — user wants to discuss]";
      }
      const status = confirmed.action !== "allow" ? "denied" : ok ? "success" : "error";
      onToolCall?.(name, args, result, status);
      currentMessages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: result,
      });
      if (confirmed.action === "discuss") {
        discussMsg = `The user wants to discuss the proposed \`${name}\` tool call before deciding.`;
        discussTcIdx = i;
        break;
      }
      if (confirmed.action === "allow" && confirmed.text) {
        currentMessages.push({ role: "user", content: `User: ${confirmed.text}` });
      }
    }
    // Add placeholder results for any tools skipped due to a "discuss" break.
    if (discussTcIdx !== -1) {
      for (let i = discussTcIdx + 1; i < toolCalls.length; i++) {
        const tc = toolCalls[i];
        currentMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: "[tool not executed — a prior tool is under discussion]",
        });
      }
    }
  }

  return { text: finalText, thought: finalThought };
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
      const icon = status === "success" ? "🟢" : status === "denied" ? "❌" : status === "error" ? "🔴" : "⚙";
      process.stdout.write(`\n[tool: ${icon} ${name}] ${result}\n\nAI: `);
    }
  );
}
