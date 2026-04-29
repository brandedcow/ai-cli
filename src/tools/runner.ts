import { registry, createToolContext, type ToolStatus } from "./index.js";
import type { ToolConfirmAction } from "../providers/types.js";

export interface PendingToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

interface ConfirmedCall {
  idx: number;
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/**
 * Runs a list of tool calls through the confirm → execute → notify loop.
 * Confirmations are sequential (user reviews one at a time).
 * Executions of approved tools run in parallel via Promise.all.
 * Caller is responsible for appending the results to their message history.
 * Returns tool results in the same order as `toolCalls`, plus placeholder
 * entries for any tools skipped after a "decline" or "block" break.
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
  cancelRequested: boolean;
}> {
  let declineIdx = -1;
  let blockIdx = -1;
  let blockMessage = "";
  let cancelRequested = false;

  // Phase 1: sequential confirmation
  const confirmedBatch: ConfirmedCall[] = [];

  for (let i = 0; i < toolCalls.length; i++) {
    const { id, name, input } = toolCalls[i];
    const confirmed: ToolConfirmAction = onToolConfirm
      ? await onToolConfirm(name, input)
      : { action: "approve" };

    if (confirmed.action === "decline") {
      onToolCall?.(name, input, "[cancelled]", "denied");
      cancelRequested = true;
      declineIdx = i;
      break;
    }

    if (confirmed.action === "block") {
      onToolCall?.(name, input, confirmed.message, "denied");
      blockIdx = i;
      blockMessage = confirmed.message;
      break;
    }

    confirmedBatch.push({ idx: i, id, name, input });
  }

  // Phase 2: parallel execution of confirmed tools
  const execResults = await Promise.all(
    confirmedBatch.map(async ({ idx, id, name, input }) => {
      let ok: boolean;
      let content: string;

      const context = createToolContext(signal, cwd, configDir, tempDir);
      try {
        const result = await registry.executeTool(name, context, input);
        ok = !result.isError;
        content = result.content;
      } catch (err) {
        ok = false;
        content = `Unexpected error executing tool "${name}": ${err instanceof Error ? err.message : String(err)}`;
      }

      const status: ToolStatus = ok ? "success" : "error";
      onToolCall?.(name, input, content, status);

      return { idx, id, content, isError: !ok };
    })
  );

  // Phase 3: assemble results in original toolCalls order
  const results: Array<{ id: string; content: string; isError: boolean }> = Array(
    toolCalls.length
  ).fill(null);

  for (const r of execResults) {
    results[r.idx] = { id: r.id, content: r.content, isError: r.isError };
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

  // Placeholders for tools skipped after a "block" break
  if (blockIdx !== -1) {
    results[blockIdx] = {
      id: toolCalls[blockIdx].id,
      content: blockMessage,
      isError: true,
    };
    for (let i = blockIdx + 1; i < toolCalls.length; i++) {
      results[i] = {
        id: toolCalls[i].id,
        content: "[tool not executed — a prior tool was blocked]",
        isError: true,
      };
    }
  }

  // Filter as safety net against unexpected nulls
  const finalResults = results.filter(Boolean) as Array<{
    id: string;
    content: string;
    isError: boolean;
  }>;

  return { results: finalResults, cancelRequested };
}
