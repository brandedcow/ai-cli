import { readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";

function getMemoryDir(cwd: string): string {
  return join(cwd, ".ai-cli", "memory");
}

/** Load all memory entries from .ai-cli/memory/ in cwd. Returns formatted string or empty string. */
export function loadMemories(cwd: string): string {
  const dir = getMemoryDir(cwd);
  if (!existsSync(dir)) return "";

  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".md") && !f.endsWith(".tmp"))
    .sort();

  if (files.length === 0) return "";

  const entries = files
    .map((f) => {
      try {
        return readFileSync(join(dir, f), "utf8").trim();
      } catch {
        return null;
      }
    })
    .filter(Boolean) as string[];

  if (entries.length === 0) return "";
  return `\n\n# MEMORY\n${entries.join("\n\n---\n\n")}`;
}
