import { MAX_LOOP_ITERATIONS } from "./config.js";
import { runToolCalls, type PendingToolCall } from "../tools/runner.js";
import type { ToolConfirmAction } from "../providers/types.js";
import type { ToolStatus } from "../tools/index.js";

export interface RunLoopCallbacks {
  onToken?: (token: string, isThinking: boolean) => void;
  onToolCall?: (
    name: string,
    input: Record<string, unknown>,
    result: string,
    status: ToolStatus
  ) => void;
  onToolConfirm?: (
    name: string,
    input: Record<string, unknown>
  ) => Promise<ToolConfirmAction>;
  onAssistantTurn?: (thought: string, text: string) => void;
  signal?: AbortSignal;
  cwd?: string;
  configDir?: string;
  tempDir?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- TState is a generic escape hatch for provider-specific turn state
export async function runAgentLoop<TMsg, TState = any>(
  initialMessages: TMsg[],
  singleTurn: (msgs: TMsg[]) => Promise<{
    text: string;
    thought: string;
    toolCalls: PendingToolCall[];
    state?: TState;
  }>,
  addAssistantTurn: (
    msgs: TMsg[],
    text: string,
    thought: string,
    toolCalls: PendingToolCall[],
    state?: TState
  ) => TMsg[],
  addToolResults: (
    msgs: TMsg[],
    results: { id: string; content: string; isError?: boolean }[]
  ) => TMsg[],
  callbacks: RunLoopCallbacks
): Promise<{ text: string; thought: string; messages: TMsg[] }> {
  let currentMessages = initialMessages;
  let finalText = "";
  let finalThought = "";
  let iterations = 0;

  for (;;) {
    if (iterations++ >= MAX_LOOP_ITERATIONS) break;

    const { text, thought, toolCalls, state } = await singleTurn(currentMessages);

    if (callbacks.signal?.aborted) break;

    // Always update internal history with the assistant's response
    currentMessages = addAssistantTurn(currentMessages, text, thought, toolCalls, state);

    if (toolCalls.length === 0) {
      finalText = text;
      finalThought = thought;
      break;
    }

    // Notify UI that this intermediate turn's thinking+text is complete, before tools run.
    callbacks.onAssistantTurn?.(thought, text);

    const { results, cancelRequested } = await runToolCalls(
      toolCalls,
      callbacks.onToolCall,
      callbacks.onToolConfirm,
      callbacks.signal,
      callbacks.cwd,
      callbacks.configDir,
      callbacks.tempDir
    );

    if (callbacks.signal?.aborted || cancelRequested) {
      break;
    }

    currentMessages = addToolResults(currentMessages, results);
  }

  return {
    text: finalText,
    thought: finalThought,
    messages: currentMessages,
  };
}
