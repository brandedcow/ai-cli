import { readFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import type { ToolConfirmAction } from "../providers/types.js";
import type { AppMode } from "../ui/types.js";

export type ToolAction = "allow" | "deny";

export interface ToolPolicy {
  defaultAction: ToolAction;
  allow?: string[];
  deny?: string[];
}

export interface PolicySet {
  [policyName: string]: ToolPolicy;
}

// Plan mode: only read-only tools permitted (hard invariant)
const PLAN_ALLOWED_TOOLS = new Set([
  "read_file", "list_directory", "grep_search", "glob",
  "git_reader", "proc_monitor", "sys_telemetry", "log_streamer", "net_tool",
  "web_fetch", "activate_skill", "save_memory", "run_checks",
]);

// Auto mode: tools requiring user confirmation (prompt, not hard-block)
const AUTO_BLOCKED_TOOLS = new Set([
  "run_shell_command", "write_file", "replace",
  "svc_control", "pkg_manager", "perm_admin", "cron_manager",
  "enter_plan_mode",
]);

function parsePoliciesFile(filePath: string): PolicySet {
  try {
    const raw = readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as PolicySet;
    }
  } catch {
    // Missing or malformed file — treat as empty
  }
  return {};
}

/**
 * Load and merge global + local policies.json.
 * Local (~/.ai-cli/ is global, ./.ai-cli/ is local) — local wins on name conflict.
 */
export function loadPolicies(configDir: string, cwd: string): PolicySet {
  const globalPath = join(homedir(), ".ai-cli", "policies.json");
  const localPath = join(cwd, ".ai-cli", "policies.json");

  const global = parsePoliciesFile(globalPath);
  const local = parsePoliciesFile(localPath);

  // Also check the passed configDir in case it differs from ~/.ai-cli
  const configDirPath = join(configDir, "policies.json");
  const configDirPolicies =
    configDirPath !== globalPath ? parsePoliciesFile(configDirPath) : {};

  return { ...global, ...configDirPolicies, ...local };
}

/**
 * Evaluate whether a tool should be allowed, blocked, or deferred to the user.
 *
 * Priority order:
 *  1. Mode check (hard invariant — persona cannot override)
 *  2. Persona policy deny list
 *  3. Persona policy allow list / defaultAction
 *  4. Return undefined → caller should prompt the user
 */
export function evaluateTool(
  toolName: string,
  mode: AppMode,
  policies: PolicySet,
  personaPolicyName?: string,
): ToolConfirmAction | undefined {
  // 1. Mode checks (always enforced, regardless of persona policy)
  if (mode === "plan") {
    if (!PLAN_ALLOWED_TOOLS.has(toolName)) {
      return { action: "block", message: `[${toolName} not available in plan mode]` };
    }
    return { action: "approve" };
  }

  if (mode === "auto") {
    if (AUTO_BLOCKED_TOOLS.has(toolName)) {
      // Prompt the user rather than hard-blocking; they opted into auto mode but
      // destructive tools still require explicit confirmation.
      return undefined;
    }
    // Auto mode: non-blocked tools fall through to persona/policy check, then auto-approve
  }

  // 2 & 3. Persona policy check
  if (personaPolicyName) {
    const policy = policies[personaPolicyName];
    if (policy) {
      if (policy.deny?.includes(toolName)) {
        return { action: "block", message: `[${toolName} blocked by persona policy "${personaPolicyName}"]` };
      }
      if (policy.allow?.includes(toolName)) {
        return { action: "approve" };
      }
      // defaultAction applies to unlisted tools
      if (policy.defaultAction === "deny") {
        return { action: "block", message: `[${toolName} not permitted by persona policy "${personaPolicyName}"]` };
      }
      if (policy.defaultAction === "allow") {
        return { action: "approve" };
      }
    }
  }

  // Auto mode with no blocking policy: auto-approve
  if (mode === "auto") {
    return { action: "approve" };
  }

  // Normal mode with no applicable policy: prompt the user
  return undefined;
}
