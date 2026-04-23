import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { getToolsSummary } from "../tools/index.js";
import type { Persona } from "./persona.js";

export const DEFAULT_MODEL = "claude-opus-4-6";
export const BASE_SYSTEM_PROMPT = "You are an AI assistant with access to the local system. You can perform shell operations, manage files, monitor processes, and more. If a tool result indicates the action was denied or failed, acknowledge it honestly — never claim the action was performed.";
export const MAX_TOKENS = 64000;
export const MAX_LOOP_ITERATIONS = 50;

/** Load CLAUDE.md from cwd, then ~/.ai-cli/CLAUDE.md, then null. */
export function loadClaudeMd(): string | null {
  const candidates = [
    join(process.cwd(), "CLAUDE.md"),
    join(homedir(), ".ai-cli", "CLAUDE.md"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        return readFileSync(p, "utf8").trim();
      } catch {
        // unreadable — try next
      }
    }
  }
  return null;
}

export function buildSystemPrompt(customPrompt?: string, persona?: Persona): string {
  const claudeMd = loadClaudeMd();
  const base = customPrompt || claudeMd || BASE_SYSTEM_PROMPT;
  const personaPrefix = persona?.prompt ? `${persona.prompt}\n\n` : "";
  return `${personaPrefix}${base}${getToolsSummary()}`;
}
