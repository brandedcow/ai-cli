import { execSync } from "child_process";
import { spawnSafe } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

let _hasRg: boolean | undefined;
function hasRg(): boolean {
  if (_hasRg === undefined) {
    try {
      execSync("which rg", { stdio: "pipe" });
      _hasRg = true;
    } catch {
      _hasRg = false;
    }
  }
  return _hasRg;
}

export const grepSearchTool: ToolProvider = {
  definition: {
    name: "grep_search",
    description: "Search for patterns across files using ripgrep (or grep fallback). Returns matching lines with file paths and line numbers.",
    input_schema: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Regex or literal string to search for" },
        path: { type: "string", description: "Directory to search in (default: cwd)" },
        file_glob: { type: "string", description: "Glob to filter files, e.g. '*.ts'" },
        case_sensitive: { type: "boolean", description: "Case-sensitive search (default: false)" },
        max_results: { type: "number", description: "Max result lines to return (default: 50)" },
      },
      required: ["pattern"],
    },
  },
  label(input: ToolInput): string {
    const glob = input.file_glob ? ` ${input.file_glob}` : "";
    const path = input.path ? ` in ${input.path}` : "";
    return `search '${input.pattern}'${glob}${path}`;
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchPath = (input.path as string | undefined) ?? context.cwd;
    const glob = input.file_glob as string | undefined;
    const caseSensitive = input.case_sensitive as boolean | undefined;
    const maxResults = (input.max_results as number | undefined) ?? 50;

    let raw: string;
    if (hasRg()) {
      const args = [
        "--line-number",
        caseSensitive ? "--case-sensitive" : "--ignore-case",
        ...(glob ? ["--glob", glob] : []),
        pattern,
        searchPath,
      ];
      const r = spawnSafe("rg", args);
      if (r.exitCode === 1) return { content: "No matches found" };
      if (r.exitCode > 1) return { content: r.stderr || "rg error", isError: true };
      raw = r.stdout;
    } else {
      const args = [
        "-r", "-n",
        ...(caseSensitive ? [] : ["-i"]),
        ...(glob ? [`--include=${glob}`] : []),
        pattern,
        searchPath,
      ];
      const r = spawnSafe("grep", args);
      if (r.exitCode > 1) return { content: r.stderr || "grep error", isError: true };
      if (r.exitCode === 1) return { content: "No matches found" };
      raw = r.stdout;
    }

    const lines = raw.split("\n");
    const trimmed = lines.slice(0, maxResults).join("\n");
    const truncated = lines.length > maxResults ? `\n... (${lines.length - maxResults} more lines truncated)` : "";
    return { content: trimmed + truncated };
  },
};
