/**
 * Module-level singleton for ToolContext state callbacks.
 * Wired up by App.tsx on mount; read by createToolContext.
 */

let _onEnterPlanMode: (() => void) | undefined;
let _onActivateSkill: ((name: string) => void) | undefined;

export function setToolContextCallbacks(cbs: {
  onEnterPlanMode?: () => void;
  onActivateSkill?: (name: string) => void;
}): void {
  _onEnterPlanMode = cbs.onEnterPlanMode;
  _onActivateSkill = cbs.onActivateSkill;
}

export function getToolContextCallbacks(): {
  onEnterPlanMode?: () => void;
  onActivateSkill?: (name: string) => void;
} {
  return { onEnterPlanMode: _onEnterPlanMode, onActivateSkill: _onActivateSkill };
}
