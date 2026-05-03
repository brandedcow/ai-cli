import { execSync } from "child_process";
import { spawnSafe, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

function detectPkgManager(preferred?: string): string {
  if (preferred && preferred !== "auto") return preferred;
  if (getIsMac()) return "brew";
  try { execSync("which apt", { stdio: "pipe" }); return "apt"; } catch { /* skip */ }
  try { execSync("which yum", { stdio: "pipe" }); return "yum"; } catch { /* skip */ }
  // No known manager found on this non-Mac system
  return "brew";
}

/**
 * Builds [binary, args] for a given manager+operation pair.
 * All arguments are passed as separate array elements — no shell interpolation.
 */
function buildSpec(
  mgr: string,
  op: string,
  pkg?: string
): [string, string[]] | null {
  switch (mgr) {
    case "brew":
      switch (op) {
        case "install": return pkg ? ["brew", ["install", pkg]] : null;
        case "update":  return ["brew", pkg ? ["upgrade", pkg] : ["upgrade"]];
        case "remove":  return pkg ? ["brew", ["uninstall", pkg]] : null;
        case "list":    return ["brew", ["list"]];
        case "search":  return pkg ? ["brew", ["search", pkg]] : null;
      }
      break;
    case "apt":
      switch (op) {
        case "install": return pkg ? ["apt-get", ["install", "-y", pkg]] : null;
        case "update":  return ["apt-get", pkg ? ["upgrade", "-y", pkg] : ["upgrade", "-y"]];
        case "remove":  return pkg ? ["apt-get", ["remove", "-y", pkg]] : null;
        case "list":    return ["apt", ["list", "--installed"]];
        case "search":  return pkg ? ["apt-cache", ["search", pkg]] : null;
      }
      break;
    case "yum":
      switch (op) {
        case "install": return pkg ? ["yum", ["install", "-y", pkg]] : null;
        case "update":  return ["yum", pkg ? ["update", "-y", pkg] : ["update", "-y"]];
        case "remove":  return pkg ? ["yum", ["remove", "-y", pkg]] : null;
        case "list":    return ["yum", ["list", "installed"]];
        case "search":  return pkg ? ["yum", ["search", pkg]] : null;
      }
      break;
  }
  return null;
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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    return input.package ? `${op} ${input.package}` : op;
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const pkg = input.package as string | undefined;
    const mgr = detectPkgManager(input.manager as string | undefined);

    const spec = buildSpec(mgr, op, pkg);
    if (!spec) {
      return { content: `Unknown manager/operation: ${mgr}/${op}`, isError: true };
    }

    const [bin, args] = spec;
    try {
      const r = spawnSafe(bin, args, { timeout: 60000 });
      const content = [r.stdout, r.stderr].filter(Boolean).join("\n") || "(no output)";
      return { content, isError: r.exitCode !== 0 };
    } catch (err) {
      return {
        content: err instanceof Error ? err.message : String(err),
        isError: true
      };
    }
  },
};
