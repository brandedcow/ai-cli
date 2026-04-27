import { resolve } from "path";
import { writeAtomicSync } from "../../utils/fs.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const writeFileTool: ToolProvider = {
  definition: {
    name: "write_file",
    description: "Write content to a file, creating it if it does not exist.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Path to the file to write" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["path", "content"],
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
      const content = (input.content as string) ?? "";
      writeAtomicSync(path, content);
      return { content: `Written ${content.length} bytes to ${rawPath}` };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
