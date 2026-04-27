import { readFileSync } from "fs";
import { resolve } from "path";
import { writeAtomicSync } from "../../utils/fs.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const replaceTool: ToolProvider = {
  definition: {
    name: "replace",
    description: "Replace an exact string in a file. The old_string must appear exactly once — provide enough surrounding context to make it unique.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Path to the file to edit" },
        old_string: { type: "string", description: "Exact string to replace (must be unique in the file)" },
        new_string: { type: "string", description: "Replacement string (empty string to delete)" },
      },
      required: ["path", "old_string", "new_string"],
    },
  },
  label(input: ToolInput): string {
    return `patch ${input.path ?? ""}`;
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const rawPath = input.path as string;
    const path = resolve(context.cwd, rawPath);
    if (!context.isSafePath(path)) {
      return { content: `Permission denied: "${rawPath}" is outside allowed directories.`, isError: true };
    }

    const oldStr = input.old_string as string;
    const newStr = input.new_string as string;
    if (typeof oldStr !== "string") return { content: `old_string must be a string`, isError: true };
    if (typeof newStr !== "string") return { content: `new_string must be a string`, isError: true };

    try {
      const fileContent = readFileSync(path, "utf8");
      const count = fileContent.split(oldStr).length - 1;
      if (count === 0) return { content: "replace failed: old_string not found", isError: true };
      if (count > 1) return { content: `replace failed: old_string not unique (${count} occurrences), provide more context`, isError: true };

      const patched = fileContent.replace(oldStr, newStr);
      writeAtomicSync(path, patched);
      return { content: `Patched ${rawPath} (${patched.length} bytes written)` };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
