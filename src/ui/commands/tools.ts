import { getToolsDisplay } from "../../tools/index.js";
import type { AppEventWithoutId } from "../../types/events.js";

export function toolsCommand(
  pushEvent: (e: AppEventWithoutId) => void,
): void {
  pushEvent({ type: "assistant", text: getToolsDisplay() });
}
