import type { AppEventWithoutId } from "../../types/events.js";

export function modelCommand(
  pushEvent: (e: AppEventWithoutId) => void,
  model: string,
  provider: string,
): void {
  pushEvent({ type: "assistant", text: `Model: ${model}\nProvider: ${provider}` });
}
