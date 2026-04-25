import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { getToolsSummary } from "../tools/index.js";
import type { Persona } from "./persona.js";

export const DEFAULT_MODEL = "claude-opus-4-6";
export const PLAN_MODE_PROMPT = `\n\n## Plan Mode\nYou are in plan mode. Do not execute any tools or take actions. Instead: ask clarifying questions to fully understand the task, then produce a detailed step-by-step implementation plan. Describe what you would do and why, but do not do it.`;
export const BASE_SYSTEM_PROMPT = "You are an AI assistant with access to the local system. You can perform shell operations, manage files, monitor processes, and more. If a tool result indicates the action was denied or failed, acknowledge it honestly — never claim the action was performed.";
export const MAX_TOKENS = 64000;
export const MAX_LOOP_ITERATIONS = 50;

/** Context window sizes by model name. Ollama models use DEFAULT_CONTEXT_WINDOW. */
export const MODEL_CONTEXT_WINDOWS: Record<string, number> = {
  "claude-opus-4-6":    200_000,
  "claude-opus-4-5":    200_000,
  "claude-sonnet-4-6":  200_000,
  "claude-sonnet-4-5":  200_000,
  "claude-haiku-4-5":   200_000,
  "claude-3-5-sonnet-20241022": 200_000,
  "claude-3-5-haiku-20241022":  200_000,
  "claude-3-opus-20240229":     200_000,
};
export const DEFAULT_CONTEXT_WINDOW = 32_000;

/** Load CLAUDE.md from cwd, then ~/.ai-cli/CLAUDE.md, then null. */
export function loadClaudeMdWithPath(): { content: string; path: string } | null {
  const candidates = [
    join(process.cwd(), "CLAUDE.md"),
    join(homedir(), ".ai-cli", "CLAUDE.md"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const content = readFileSync(p, "utf8").trim();
        return { content, path: p };
      } catch {
        // unreadable — try next
      }
    }
  }
  return null;
}

export function loadClaudeMd(): string | null {
  return loadClaudeMdWithPath()?.content ?? null;
}

export function buildSystemPrompt(customPrompt?: string, persona?: Persona): string {
  const claudeMd = loadClaudeMd();
  const base = customPrompt || claudeMd || BASE_SYSTEM_PROMPT;
  const personaPrefix = persona?.prompt ? `${persona.prompt}\n\n` : "";
  return `${personaPrefix}${base}${getToolsSummary()}`;
}
