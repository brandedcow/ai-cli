import { readFileSync, unlinkSync, readdirSync, cpSync, renameSync } from "fs";
import { resolve } from "path";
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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    const path = String(input.path ?? "");
    const dest = input.destination ? " → " + String(input.destination) : "";
    return `${op} ${path}${dest}`.trim();
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const rawPath = input.path as any;

    if (typeof rawPath !== "string") {
      return { content: `Invalid path: expected string, got ${typeof rawPath}`, isError: true };
    }

    const path = resolve(context.cwd, rawPath);

    try {
      switch (op) {
        case "read": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${rawPath}" is outside allowed directories.`,
              isError: true,
            };
          }
          return { content: readFileSync(path, "utf8") };
        }
        case "write": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${rawPath}" is outside allowed directories.`,
              isError: true
            };
          }
          const content = (input.content as string) ?? "";
          writeAtomicSync(path, content);
          return { content: `Written ${content.length} bytes to ${rawPath}` };
        }
        case "delete": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${rawPath}" is outside allowed directories.`,
              isError: true
            };
          }
          unlinkSync(path);
          return { content: `Deleted ${rawPath}` };
        }
        case "list": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${rawPath}" is outside allowed directories.`,
              isError: true,
            };
          }
          const entries = readdirSync(path, { withFileTypes: true });
          const content = entries.map((e) => `${e.isDirectory() ? "d" : "-"} ${e.name}`).join("\n") || "(empty)";
          return { content };
        }
        case "move": {
          const rawDest = input.destination as any;
          if (typeof rawDest !== "string") {
            return { content: `Invalid destination: expected string, got ${typeof rawDest}`, isError: true };
          }
          const dest = resolve(context.cwd, rawDest);
          if (!context.isSafePath(path) || !context.isSafePath(dest)) {
            return {
              content: "Permission denied: path or destination is outside allowed directories.",
              isError: true
            };
          }
          renameSync(path, dest);
          return { content: `Moved ${rawPath} → ${rawDest}` };
        }
        case "copy": {
          const rawDest = input.destination as any;
          if (typeof rawDest !== "string") {
            return { content: `Invalid destination: expected string, got ${typeof rawDest}`, isError: true };
          }
          const dest = resolve(context.cwd, rawDest);
          if (!context.isSafePath(path) || !context.isSafePath(dest)) {
            return {
              content: "Permission denied: path or destination is outside allowed directories.",
              isError: true
            };
          }
          cpSync(path, dest, { recursive: true });
          return { content: `Copied ${rawPath} → ${rawDest}` };
        }
        case "patch": {
          if (!context.isSafePath(path)) {
            return {
              content: `Permission denied: path "${rawPath}" is outside allowed directories.`,
              isError: true,
            };
          }
          const oldStr = input.old_string as any;
          const newStr = input.new_string as any;
          if (typeof oldStr !== "string") return { content: `patch failed: old_string must be a string, got ${typeof oldStr}`, isError: true };
          if (typeof newStr !== "string") return { content: `patch failed: new_string must be a string, got ${typeof newStr}`, isError: true };

          const fileContent = readFileSync(path, "utf8");
          const count = fileContent.split(oldStr).length - 1;
          if (count === 0) return { content: "patch failed: old_string not found", isError: true };
          if (count > 1) return { content: `patch failed: old_string not unique (${count} occurrences), provide more context`, isError: true };

          const patched = fileContent.replace(oldStr, newStr);
          writeAtomicSync(path, patched);
          return { content: `Patched ${rawPath} (${patched.length} bytes written)` };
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
