import { statSync } from "fs";
import { sh, spawnSafe } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

const PERMS_RE = /^([0-7]{3,4}|[ugoa]*[+\-=][rwxstXugo]+)$/;
const OWNER_RE = /^[\w.-]+(:([\w.-]+))?$/;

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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    return input.path ? `${op} ${input.path}` : op;
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "whoami":
          return { content: sh(`id && groups`) };
        case "sudo_check":
          return { content: sh(`sudo -n true 2>&1 && echo "sudo: available" || echo "sudo: requires password or not allowed"`) };
        case "chmod": {
          if (!input.path || !input.permissions) {
            return { content: "path and permissions required", isError: true };
          }
          const perms = input.permissions as string;
          if (!PERMS_RE.test(perms)) {
            return { content: `Invalid permissions format: "${perms}"`, isError: true };
          }
          const r = spawnSafe("chmod", [perms, input.path as string]);
          return { content: r.stdout || `chmod ${perms} applied`, isError: r.exitCode !== 0 };
        }
        case "chown": {
          if (!input.path || !input.owner) {
            return { content: "path and owner required", isError: true };
          }
          const owner = input.owner as string;
          if (!OWNER_RE.test(owner)) {
            return { content: `Invalid owner format: "${owner}"`, isError: true };
          }
          const r = spawnSafe("chown", [owner, input.path as string]);
          return { content: r.stdout || `chown ${owner} applied`, isError: r.exitCode !== 0 };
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
