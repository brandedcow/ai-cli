import type { ToolStatus } from "../tools/index.js";

export type AppEvent = (
  | { type: "user";         text: string }
  | { type: "thinking";     text: string }
  | { type: "assistant";    text: string }
  | { type: "plan_saved";   path: string }
  | { type: "tool_call";    name: string; input: Record<string, unknown>; result: string; status: ToolStatus }
  | { type: "confirmation"; name: string; input: Record<string, unknown>; action: "approve" | "trust" | "decline" | "block" }
  | { type: "context_trim"; keepLast: number }
) & { id: string };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type AppEventWithoutId = DistributiveOmit<AppEvent, "id">;
