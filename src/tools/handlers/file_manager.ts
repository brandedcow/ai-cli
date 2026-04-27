import { readFileSync, unlinkSync, readdirSync, cpSync, renameSync } from "fs";
import { writeAtomicSync } from "../../utils/fs.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const fileManagerTool: ToolProvider = {
  definition: {
    name: "file_manager",
    description: "CRUD file operations: read, write, delete, list directory, move, copy.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["read", "write", "delete", "list", "move", "copy", "patch"],
          description: "Operation to perform",
        },
        path: { type: "string", description: "Source file or directory path" },
        content: { type: "string", description: "Content to write (write only)" },
        destination: { type: "string", description: "Destination path (move/copy only)" },
        old_string: { type: "string", description: "Exact string to replace (patch only)" },
        new_string: { type: "string", description: "Replacement string (patch only, empty string to delete)" },
      },
      required: ["operation", "path"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const path = input.path as string;

    try {
      switch (op) {
        case "read": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${path}" is outside allowed directories.`,
              isError: true,
            };
          }
          return { content: readFileSync(path, "utf8") };
        }
        case "write": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${path}" is outside allowed directories.`,
              isError: true
            };
          }
          const content = (input.content as string) ?? "";
          writeAtomicSync(path, content);
          return { content: `Written ${content.length} bytes to ${path}` };
        }
        case "delete": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${path}" is outside allowed directories.`,
              isError: true
            };
          }
          unlinkSync(path);
          return { content: `Deleted ${path}` };
        }
        case "list": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${path}" is outside allowed directories.`,
              isError: true,
            };
          }
          const entries = readdirSync(path, { withFileTypes: true });
          const content = entries.map((e) => `${e.isDirectory() ? "d" : "-"} ${e.name}`).join("\n") || "(empty)";
          return { content };
        }
        case "move": {
          const dest = input.destination as string;
          if (!context.isSafePath(path) || !context.isSafePath(dest)) {
            return {
              content: "Permission denied: path or destination is outside allowed directories.",
              isError: true
            };
          }
          renameSync(path, dest);
          return { content: `Moved ${path} → ${dest}` };
        }
        case "copy": {
          const dest = input.destination as string;
          if (!context.isSafePath(path) || !context.isSafePath(dest)) {
            return {
              content: "Permission denied: path or destination is outside allowed directories.",
              isError: true
            };
          }
          cpSync(path, dest, { recursive: true });
          return { content: `Copied ${path} → ${dest}` };
        }
        case "patch": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${path}" is outside allowed directories.`,
              isError: true,
            };
          }
          const oldStr = input.old_string as string | undefined;
          const newStr = input.new_string as string | undefined;
          if (!oldStr) return { content: "patch failed: old_string is required", isError: true };
          if (newStr === undefined) return { content: "patch failed: new_string is required", isError: true };

          const fileContent = readFileSync(path, "utf8");
          const count = fileContent.split(oldStr).length - 1;
          if (count === 0) return { content: "patch failed: old_string not found", isError: true };
          if (count > 1) return { content: `patch failed: old_string not unique (${count} occurrences), provide more context`, isError: true };

          const patched = fileContent.replace(oldStr, newStr);
          writeAtomicSync(path, patched);
          return { content: `Patched ${path} (${patched.length} bytes written)` };
        }
        default:
          return { content: `Unknown operation: ${op}`, isError: true };
      }
    } catch (err) {
      return {
        content: err instanceof Error ? err.message : String(err),
        isError: true
      };
    }
  },
};
