import { getToolsSummary } from "./tools.js";

export const DEFAULT_MODEL = "claude-opus-4-6";
export const BASE_SYSTEM_PROMPT = "You are an AI assistant with access to the local system. You can perform shell operations, manage files, monitor processes, and more. If a tool result indicates the action was denied or failed, acknowledge it honestly — never claim the action was performed.";
export const MAX_TOKENS = 64000;
export const MAX_LOOP_ITERATIONS = 50;

export function buildSystemPrompt(customPrompt?: string): string {
  const base = customPrompt || BASE_SYSTEM_PROMPT;
  return `${base}${getToolsSummary()}`;
}
