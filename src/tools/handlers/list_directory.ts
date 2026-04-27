import { readdirSync } from "fs";
import { resolve } from "path";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const listDirectoryTool: ToolProvider = {
  definition: {
    name: "list_directory",
    description: "List the contents of a directory.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Path to the directory to list" },
      },
      required: ["path"],
    },
  },
  label(input: ToolInput): string {
    return String(input.path ?? "");
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const rawPath = input.path as string;
    const path = resolve(context.cwd, rawPath);
    if (!context.isSafePath(path)) {
      return { content: `Permission denied: "${rawPath}" is outside allowed directories.`, isError: true };
    }
    try {
      const entries = readdirSync(path, { withFileTypes: true });
      const content = entries.map((e) => `${e.isDirectory() ? "d" : "-"} ${e.name}`).join("\n") || "(empty)";
      return { content };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
