import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import type { ToolConfirmAction } from "../../providers/types.js";
import type { AppEventWithoutId } from "../../types/events.js";
import type { AppMode } from "../types.js";
import { evaluateTool, type PolicySet } from "../../core/policy.js";

function baseCommand(cmd: string): string {
  const tokens = cmd.trim().split(/\s+/);
  return tokens.slice(0, 2).join(" ");
}

function trustKey(name: string, input: Record<string, unknown>): string {
  if (name === "run_shell_command" && typeof input.command === "string") {
    return `${name}:${baseCommand(input.command)}`;
  }
  return `${name}:${JSON.stringify(input, Object.keys(input).sort())}`;
}

export interface ToolCoordinator {
  pendingConfirm: { name: string; input: Record<string, unknown> } | null;
  onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>;
  handleConfirm: (result: ToolConfirmAction, pushEvent: (event: AppEventWithoutId) => void) => void;
  cancelPending: () => void;
}

export function useToolCoordinator(
  mode: AppMode = "normal",
  personaPolicyName?: string,
  policies: PolicySet = {},
): ToolCoordinator {
  const [pendingConfirm, setPendingConfirm] = useState<{
    name: string;
    input: Record<string, unknown>;
  } | null>(null);

  const confirmResolveRef = useRef<((v: ToolConfirmAction) => void) | null>(null);
  const pendingConfirmRef = useRef<{ name: string; input: Record<string, unknown> } | null>(null);
  const sessionTrusted = useRef<Set<string>>(new Set());

  const onToolConfirm = useCallback(
    (name: string, input: Record<string, unknown>): Promise<ToolConfirmAction> => {
      // Session-trusted calls skip policy and UI prompt (keyed by name + serialized input)
      const key = trustKey(name, input);
      if (sessionTrusted.current.has(key)) {
        return Promise.resolve({ action: "approve" });
      }

      const decision = evaluateTool(name, mode, policies, personaPolicyName);

      // Policy/mode returned a definitive answer — no UI needed
      if (decision !== undefined) {
        return Promise.resolve(decision);
      }

      // Normal mode with no policy match: prompt the user
      return new Promise((resolve) => {
        confirmResolveRef.current = resolve;
        pendingConfirmRef.current = { name, input };
        setPendingConfirm({ name, input });
      });
    },
    [mode, personaPolicyName, policies],
  );

  const handleConfirm = useCallback(
    (result: ToolConfirmAction, pushEvent: (event: AppEventWithoutId) => void) => {
      const pending = pendingConfirmRef.current;
      setPendingConfirm(null);

      if (pending) {
        // Add to session trust list when user picks "trust" (keyed by name + input)
        if (result.action === "trust") {
          sessionTrusted.current.add(trustKey(pending.name, pending.input));
        }

        pushEvent({
          type: "confirmation",
          name: pending.name,
          input: pending.input,
          action: result.action,
        });
      }

      confirmResolveRef.current?.(result);
      confirmResolveRef.current = null;
      pendingConfirmRef.current = null;
    },
    [],
  );

  // If mode changes to auto while a prompt is pending, re-evaluate
  useEffect(() => {
    if (mode === "auto" && confirmResolveRef.current && pendingConfirmRef.current) {
      const { name } = pendingConfirmRef.current;
      const decision = evaluateTool(name, mode, policies, personaPolicyName);
      if (decision !== undefined) {
        setPendingConfirm(null);
        confirmResolveRef.current(decision);
        confirmResolveRef.current = null;
        pendingConfirmRef.current = null;
      }
    }
  }, [mode, policies, personaPolicyName]);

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
    [pendingConfirm, onToolConfirm, handleConfirm, cancelPending],
  );
}
