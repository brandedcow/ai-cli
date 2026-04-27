import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import type { ToolConfirmAction } from "../../providers/types.js";
import type { AppEvent, AppEventWithoutId } from "../../types/events.js";
import type { AppMode } from "../types.js";

export interface ToolCoordinator {
  pendingConfirm: { name: string; input: Record<string, unknown> } | null;
  onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>;
  handleConfirm: (result: ToolConfirmAction, pushEvent: (event: AppEventWithoutId) => void) => void;
  cancelPending: () => void;
}

const PLAN_ALLOWED_TOOLS = new Set([
  "read_file", "list_directory", "grep_search", "glob",
  "git_reader", "proc_monitor", "sys_telemetry", "log_streamer", "net_tool",
  "web_fetch", "ask_user", "activate_skill", "save_memory",
]);
const AUTO_BLOCKED_TOOLS = new Set([
  "run_shell_command", "write_file", "replace",
  "verify", "svc_control", "pkg_manager", "perm_admin", "cron_manager",
  "enter_plan_mode",
]);

export function getPlanDecision(name: string, _input: Record<string, unknown>): ToolConfirmAction {
  if (!PLAN_ALLOWED_TOOLS.has(name)) {
    return { action: "block", message: `[${name} not available in plan mode]` };
  }
  return { action: "allow" };
}

export function getAutoDecision(name: string, _input: Record<string, unknown>): ToolConfirmAction {
  if (AUTO_BLOCKED_TOOLS.has(name)) {
    return { action: "block", message: `[${name} not available in auto mode]` };
  }
  return { action: "allow" };
}

export function useToolCoordinator(mode: AppMode = "normal"): ToolCoordinator {
  const [pendingConfirm, setPendingConfirm] = useState<{
    name: string;
    input: Record<string, unknown>;
  } | null>(null);

  const confirmResolveRef = useRef<((v: ToolConfirmAction) => void) | null>(null);
  const pendingConfirmRef = useRef<{ name: string; input: Record<string, unknown> } | null>(null);

  const onToolConfirm = useCallback(
    (name: string, input: Record<string, unknown>): Promise<ToolConfirmAction> => {
      if (mode === "plan") {
        return Promise.resolve(getPlanDecision(name, input));
      }
      if (mode === "auto") {
        const decision = getAutoDecision(name, input);
        if (decision.action === "allow") {
          return Promise.resolve(decision);
        }
        // Fall back to manual confirmation if auto mode blocks the tool
      }

      return new Promise((resolve) => {
        confirmResolveRef.current = resolve;
        pendingConfirmRef.current = { name, input };
        setPendingConfirm({ name, input });
      });
    },
    [mode]
  );

  const handleConfirm = useCallback(
    (result: ToolConfirmAction, pushEvent: (event: AppEventWithoutId) => void) => {
      const pending = pendingConfirmRef.current;
      setPendingConfirm(null);
      if (pending) {
        pushEvent({
          type: "confirmation",
          name: pending.name,
          input: pending.input,
          action: result.action,
          text: "text" in result ? result.text : undefined,
        });
      }
      confirmResolveRef.current?.(result);
      confirmResolveRef.current = null;
      pendingConfirmRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (mode === "auto" && confirmResolveRef.current && pendingConfirmRef.current) {
      const { name, input } = pendingConfirmRef.current;
      const decision = getAutoDecision(name, input);
      if (decision.action === "allow") {
        setPendingConfirm(null);
        confirmResolveRef.current(decision);
        confirmResolveRef.current = null;
        pendingConfirmRef.current = null;
      }
    }
  }, [mode]);

  const cancelPending = useCallback(() => {
    confirmResolveRef.current?.({ action: "decline" });
    confirmResolveRef.current = null;
    pendingConfirmRef.current = null;
    setPendingConfirm(null);
  }, []);

  return useMemo(
    () => ({
      pendingConfirm,
      onToolConfirm,
      handleConfirm,
      cancelPending,
    }),
    [pendingConfirm, onToolConfirm, handleConfirm, cancelPending]
  );
}
