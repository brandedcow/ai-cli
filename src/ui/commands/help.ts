import { ALL_COMMANDS } from "../../core/commands.js";
import type { AppEventWithoutId } from "../../types/events.js";

export function helpCommand(
  pushEvent: (e: AppEventWithoutId) => void,
): void {
  pushEvent({
    type: "assistant",
    text: ALL_COMMANDS.map((c) => `/${c.name} — ${c.description}`).join("\n"),
  });
}
