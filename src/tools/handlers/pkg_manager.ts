import { execSync } from "child_process";
import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

function detectPkgManager(preferred?: string): string {
  if (preferred && preferred !== "auto") return preferred;
  if (getIsMac()) return "brew";
  try { execSync("which apt", { stdio: "pipe" }); return "apt"; } catch { /* skip */ }
  try { execSync("which yum", { stdio: "pipe" }); return "yum"; } catch { /* skip */ }
  return "brew";
}

export const pkgManagerTool: ToolProvider = {
  definition: {
    name: "pkg_manager",
    description: "Install, update, remove, or list packages via brew (macOS), apt, or yum.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["install", "update", "remove", "list", "search"],
          description: "Package operation",
        },
        package: { type: "string", description: "Package name (not required for list/update)" },
        manager: {
          type: "string",
          enum: ["brew", "apt", "yum", "auto"],
          description: "Package manager to use. auto = detect from system (default)",
        },
      },
      required: ["operation"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const pkg = input.package as string | undefined;
    const mgr = detectPkgManager(input.manager as string | undefined);

    const cmds: Record<string, Record<string, string>> = {
      brew:    { install: `brew install ${pkg}`, update: `brew upgrade ${pkg ?? ""}`, remove: `brew uninstall ${pkg}`, list: `brew list`, search: `brew search ${pkg}` },
      apt:     { install: `apt-get install -y ${pkg}`, update: `apt-get upgrade -y ${pkg ?? ""}`, remove: `apt-get remove -y ${pkg}`, list: `apt list --installed`, search: `apt-cache search ${pkg}` },
      yum:     { install: `yum install -y ${pkg}`, update: `yum update -y ${pkg ?? ""}`, remove: `yum remove -y ${pkg}`, list: `yum list installed`, search: `yum search ${pkg}` },
    };

    const cmd = cmds[mgr]?.[op];
    if (!cmd) return { content: `Unknown manager/operation: ${mgr}/${op}`, isError: true };

    try {
      return { content: sh(cmd, 60000) };
    } catch (err) {
      return { 
        content: err instanceof Error ? err.message : String(err),
        isError: true 
      };
    }
  },
};
