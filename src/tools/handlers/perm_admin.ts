import { statSync } from "fs";
import { sh } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const permAdminTool: ToolProvider = {
  definition: {
    name: "perm_admin",
    description: "Check current user, sudo status, and modify file permissions (chmod/chown).",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["whoami", "sudo_check", "chmod", "chown", "stat"],
          description: "whoami: current user/groups; sudo_check: sudo privileges; chmod/chown: change permissions; stat: file metadata",
        },
        path: { type: "string", description: "File or directory path (chmod/chown/stat)" },
        permissions: { type: "string", description: "Permission string, e.g. '755' or 'u+x' (chmod)" },
        owner: { type: "string", description: "owner[:group] to set (chown)" },
      },
      required: ["operation"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "whoami":
          return { content: sh(`id && groups`) };
        case "sudo_check":
          return { content: sh(`sudo -n true 2>&1 && echo "sudo: available" || echo "sudo: requires password or not allowed"`) };
        case "chmod": {
          if (!input.path || !input.permissions) return { content: "path and permissions required", isError: true };
          return { content: sh(`chmod ${input.permissions} "${input.path}"`) };
        }
        case "chown": {
          if (!input.path || !input.owner) return { content: "path and owner required", isError: true };
          return { content: sh(`chown ${input.owner} "${input.path}"`) };
        }
        case "stat": {
          if (!input.path) return { content: "path required", isError: true };
          const s = statSync(input.path as string);
          return { content: JSON.stringify({ size: s.size, mode: s.mode.toString(8), uid: s.uid, gid: s.gid, mtime: s.mtime }, null, 2) };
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
