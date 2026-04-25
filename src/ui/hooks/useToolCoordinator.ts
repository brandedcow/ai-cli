import { useState, useCallback, useRef, useMemo } from "react";
import type { ToolConfirmAction } from "../../providers/types.js";
import type { AppEvent, AppEventWithoutId } from "../../types/events.js";
import type { AppMode } from "../types.js";

export interface ToolCoordinator {
  pendingConfirm: { name: string; input: Record<string, unknown> } | null;
  onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>;
  handleConfirm: (result: ToolConfirmAction, pushEvent: (event: AppEventWithoutId) => void) => void;
  cancelPending: () => void;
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
        return Promise.resolve({ action: "block", message: "[tool not available in plan mode]" });
      }
      if (mode === "auto") {
        return Promise.resolve({ action: "allow" });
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

  const cancelPending = useCallback(() => {
    confirmResolveRef.current?.({ action: "decline" });
    confirmResolveRef.current = null;
    pendingConfirmRef.current = null;
    setPendingConfirm(null);
  }, []);

  return useMemo(() => ({
    pendingConfirm,
    onToolConfirm,
    handleConfirm,
    cancelPending,
  }), [pendingConfirm, onToolConfirm, handleConfirm, cancelPending]);
}
