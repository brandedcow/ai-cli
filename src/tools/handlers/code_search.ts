import { execSync } from "child_process";
import { sh } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

function hasRg(): boolean {
  try {
    execSync("which rg", { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

export const codeSearchTool: ToolProvider = {
  definition: {
    name: "code_search",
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
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchPath = (input.path as string | undefined) ?? context.cwd;
    const glob = input.file_glob as string | undefined;
    const caseSensitive = input.case_sensitive as boolean | undefined;
    const maxResults = (input.max_results as number | undefined) ?? 50;

    let cmd: string;
    if (hasRg()) {
      const flags = [
        "--line-number",
        caseSensitive ? "--case-sensitive" : "--ignore-case",
        glob ? `--glob '${glob}'` : "",
      ].filter(Boolean).join(" ");
      cmd = `rg ${flags} '${pattern}' '${searchPath}'`;
    } else {
      const flags = [
        "-r", "-n",
        caseSensitive ? "" : "-i",
        glob ? `--include='${glob}'` : "",
      ].filter(Boolean).join(" ");
      cmd = `grep ${flags} '${pattern}' '${searchPath}'`;
    }

    let raw: string;
    try {
      raw = sh(cmd);
    } catch {
      // grep/rg exit non-zero when no matches found
      return { content: "No matches found" };
    }
    if (!raw || raw === "(no output)") return { content: "No matches found" };

    const lines = raw.split("\n");
    const trimmed = lines.slice(0, maxResults).join("\n");
    const truncated = lines.length > maxResults ? `\n... (${lines.length - maxResults} more lines truncated)` : "";
    return { content: trimmed + truncated };
  },
};
