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

interface ConfirmedCall {
  idx: number;
  id: string;
  name: string;
  input: Record<string, unknown>;
  action: ToolConfirmAction;
}

/**
 * Runs a list of tool calls through the confirm → execute → notify loop.
 * Confirmations are sequential (user reviews one at a time).
 * Executions of approved tools run in parallel via Promise.all.
 * Caller is responsible for appending the results to their message history.
 * Returns tool results in the same order as `toolCalls`, plus placeholder
 * entries for any tools skipped after a "discuss" or "decline" break.
 *
 * Ordering invariant: Promise.all (Phase 2) is fully awaited before Phase 3
 * assembles results, so parallel executions never race with placeholder writes.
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
  signal?: AbortSignal,
  cwd?: string,
  configDir?: string,
  tempDir?: string
): Promise<{
  results: Array<{ id: string; content: string; isError: boolean }>;
  userTexts: string[];
  discussMsg: string | null;
  cancelRequested: boolean;
}> {
  const userTexts: string[] = [];
  let discussMsg: string | null = null;
  let discussIdx = -1;
  let declineIdx = -1;
  let cancelRequested = false;

  // Phase 1: sequential confirmation
  const confirmedBatch: ConfirmedCall[] = [];

  for (let i = 0; i < toolCalls.length; i++) {
    const { id, name, input } = toolCalls[i];
    const confirmed: ToolConfirmAction = onToolConfirm
      ? await onToolConfirm(name, input)
      : { action: "allow" };

    if (confirmed.action === "decline") {
      onToolCall?.(name, input, "[cancelled]", "denied");
      cancelRequested = true;
      declineIdx = i;
      break;
    }

    if (confirmed.action === "discuss") {
      onToolCall?.(name, input, "[tool execution paused — user wants to discuss]", "denied");
      discussMsg = `The user wants to discuss the proposed \`${name}\` tool call before deciding.`;
      discussIdx = i;
      break;
    }

    confirmedBatch.push({ idx: i, id, name, input, action: confirmed });

    if (confirmed.action === "allow" && confirmed.text && name !== "ask_user") {
      userTexts.push(`User: ${confirmed.text}`);
    }
  }

  // Phase 2: parallel execution of confirmed tools
  const execResults = await Promise.all(
    confirmedBatch.map(async ({ idx, id, name, input, action }) => {
      let ok: boolean;
      let content: string;

      if (action.action === "allow") {
        if (name === "ask_user") {
          // User's typed note is the direct answer
          ok = true;
          content = action.text || "";
        } else {
          const context = createToolContext(signal, cwd, configDir, tempDir);
          try {
            const result = await registry.executeTool(name, context, input);
            ok = !result.isError;
            content = result.content;
          } catch (err) {
            ok = false;
            content = `Unexpected error executing tool "${name}": ${err instanceof Error ? err.message : String(err)}`;
          }
        }
      } else if (action.action === "block") {
        ok = false;
        content = action.message;
      } else {
        // Fallback for completeness, though Phase 1 prevents discuss/decline here
        ok = false;
        content = "[tool blocked]";
      }

      const status: ToolStatus =
        action.action !== "allow" ? "denied" : ok ? "success" : "error";

      // Fire notification as each result is ready (preserves per-tool notification behavior)
      onToolCall?.(name, input, content, status);

      return {
        idx,
        id,
        content,
        isError: action.action === "allow" ? !ok : true,
      };
    })
  );

  // Phase 3: assemble results in original toolCalls order
  const results: Array<{ id: string; content: string; isError: boolean }> = Array(
    toolCalls.length
  ).fill(null);

  for (const r of execResults) {
    results[r.idx] = { id: r.id, content: r.content, isError: r.isError };
  }

  // Placeholders for tools skipped after a "discuss" break
  if (discussIdx !== -1) {
    for (let i = discussIdx + 1; i < toolCalls.length; i++) {
      results[i] = {
        id: toolCalls[i].id,
        content: "[tool not executed — a prior tool is under discussion]",
        isError: true,
      };
    }
    // Also add the discuss tool itself as a placeholder (it was never executed)
    results[discussIdx] = {
      id: toolCalls[discussIdx].id,
      content: "[tool execution paused — user wants to discuss]",
      isError: true,
    };
  }

  // Placeholders for tools skipped after a "decline" break
  if (declineIdx !== -1) {
    results[declineIdx] = {
      id: toolCalls[declineIdx].id,
      content: "[cancelled]",
      isError: true,
    };
    for (let i = declineIdx + 1; i < toolCalls.length; i++) {
      results[i] = {
        id: toolCalls[i].id,
        content: "[tool not executed — a prior tool was declined]",
        isError: true,
      };
    }
  }

  // All slots should now be filled; filter as safety net against unexpected nulls
  const finalResults = results.filter(Boolean) as Array<{
    id: string;
    content: string;
    isError: boolean;
  }>;

  return { results: finalResults, userTexts, discussMsg, cancelRequested };
}
