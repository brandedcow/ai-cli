import { registry, createToolContext, type ToolStatus } from "./index.js";
import type { ToolConfirmAction } from "../providers/types.js";

export interface PendingToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolRunResult {
  /** Message to inject as next user turn when action === "discuss" */
  discussMsg: string | null;
  cancelRequested: boolean;
}

/**
 * Runs a list of tool calls through the confirm → execute → notify loop.
 * Caller is responsible for appending the results to their message history.
 * Returns tool results in the same order as `toolCalls`, plus placeholder
 * entries for any tools skipped after a "discuss" break.
 */
export async function runToolCalls(
  toolCalls: PendingToolCall[],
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
  signal?: AbortSignal
): Promise<{
  results: Array<{ id: string; content: string; isError: boolean }>;
  userTexts: string[];
  discussMsg: string | null;
  cancelRequested: boolean;
}> {
  const results: Array<{ id: string; content: string; isError: boolean }> = [];
  const userTexts: string[] = [];
  let discussMsg: string | null = null;
  let discussIdx = -1;
  let cancelRequested = false;

  for (let i = 0; i < toolCalls.length; i++) {
    const { id, name, input } = toolCalls[i];
    const confirmed: ToolConfirmAction = onToolConfirm
      ? await onToolConfirm(name, input)
      : { action: "allow" };

    let ok: boolean;
    let content: string;

    if (confirmed.action === "allow") {
      const context = createToolContext(signal);
      try {
        const result = await registry.executeTool(name, context, input);
        ok = !result.isError;
        content = result.content;
      } catch (err) {
        ok = false;
        content = `Unexpected error executing tool "${name}": ${err instanceof Error ? err.message : String(err)}`;
      }
    } else if (confirmed.action === "block") {
      ok = false;
      content = confirmed.message;
    } else {
      ok = false;
      content = confirmed.action === "decline"
        ? "[cancelled]"
        : "[tool execution paused — user wants to discuss]";
    }

    const status: ToolStatus =
      confirmed.action !== "allow" ? "denied" : ok ? "success" : "error";

    onToolCall?.(name, input, content, status);
    const isError =
      confirmed.action === "decline" ||
      confirmed.action === "discuss" ||
      (confirmed.action === "allow" && !ok);
    results.push({ id, content, isError });

    if (confirmed.action === "decline") {
      cancelRequested = true;
      break;
    }

    if (confirmed.action === "discuss") {
      discussMsg = `The user wants to discuss the proposed \`${name}\` tool call before deciding.`;
      discussIdx = i;
      break;
    }

    if (confirmed.action === "allow" && confirmed.text) {
      userTexts.push(`User: ${confirmed.text}`);
    }
  }

  // Placeholders for tools skipped after a "discuss" break
  if (discussIdx !== -1) {
    for (let i = discussIdx + 1; i < toolCalls.length; i++) {
      results.push({
        id: toolCalls[i].id,
        content: "[tool not executed — a prior tool is under discussion]",
        isError: true,
      });
    }
  }

  return { results, userTexts, discussMsg, cancelRequested };
}
