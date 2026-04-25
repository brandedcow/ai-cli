import type { ToolStatus } from "../tools/index.js";

export type AppEvent = (
  | { type: "user";         text: string }
  | { type: "thinking";     text: string }
  | { type: "assistant";    text: string }
  | { type: "tool_call";    name: string; input: Record<string, unknown>; result: string; status: ToolStatus }
  | { type: "confirmation"; name: string; input: Record<string, unknown>; action: "allow" | "discuss" | "decline" | "block"; text?: string }
  | { type: "context_trim"; keepLast: number }
) & { id: string };

export type AppEventWithoutId = Omit<AppEvent, "id">;
