import type { Dispatch, SetStateAction } from "react";
import type { ContextManager, ContextUsage } from "../../core/context.js";
import type { ChatManager } from "../hooks/useChatManager.js";

export function clearCommand(
  chat: Pick<ChatManager, "clearHistory" | "llmMessages">,
  contextManager: ContextManager,
  setContextUsage: (u: ContextUsage) => void,
  setClearCount: Dispatch<SetStateAction<number>>,
): void {
  console.clear();
  process.stdout.write("\x1B[3J\x1B[H");
  chat.clearHistory(contextManager);
  setContextUsage(contextManager.getUsage([]));
  setClearCount((c) => c + 1);
}
