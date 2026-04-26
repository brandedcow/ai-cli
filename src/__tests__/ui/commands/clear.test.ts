import { describe, it, expect, vi, beforeEach } from "vitest";
import { clearCommand } from "../../../ui/commands/clear.js";
import type { ContextManager, ContextUsage } from "../../../core/context.js";
import type { ChatManager } from "../../../ui/hooks/useChatManager.js";

const mockUsage: ContextUsage = {
  segments: [],
  history: { name: "history", key: "history", enabled: true, chars: 0, tokens: 0, pct: 0 },
  totalTokens: 0,
  contextWindow: 4096,
  totalPct: 0,
};

function makeChat(): Pick<ChatManager, "clearHistory" | "llmMessages"> {
  return {
    clearHistory: vi.fn(),
    llmMessages: [],
  };
}

function makeContextManager(): ContextManager {
  return {
    getUsage: vi.fn().mockReturnValue(mockUsage),
  } as unknown as ContextManager;
}

describe("clearCommand", () => {
  let consoleClearSpy: ReturnType<typeof vi.spyOn>;
  let stdoutSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleClearSpy = vi.spyOn(console, "clear").mockImplementation(() => {});
    stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });

  it("clears the terminal", () => {
    const chat = makeChat();
    const contextManager = makeContextManager();
    const setContextUsage = vi.fn();
    const setClearCount = vi.fn();

    clearCommand(chat, contextManager, setContextUsage, setClearCount);

    expect(consoleClearSpy).toHaveBeenCalledOnce();
    expect(stdoutSpy).toHaveBeenCalledWith("\x1B[3J\x1B[H");
  });

  it("clears chat history with the context manager", () => {
    const chat = makeChat();
    const contextManager = makeContextManager();
    const setContextUsage = vi.fn();
    const setClearCount = vi.fn();

    clearCommand(chat, contextManager, setContextUsage, setClearCount);

    expect(chat.clearHistory).toHaveBeenCalledOnce();
    expect(chat.clearHistory).toHaveBeenCalledWith(contextManager);
  });

  it("updates context usage with empty messages", () => {
    const chat = makeChat();
    const contextManager = makeContextManager();
    const setContextUsage = vi.fn();
    const setClearCount = vi.fn();

    clearCommand(chat, contextManager, setContextUsage, setClearCount);

    expect(contextManager.getUsage).toHaveBeenCalledWith([]);
    expect(setContextUsage).toHaveBeenCalledWith(mockUsage);
  });

  it("increments clear count", () => {
    const chat = makeChat();
    const contextManager = makeContextManager();
    const setContextUsage = vi.fn();
    const setClearCount = vi.fn();

    clearCommand(chat, contextManager, setContextUsage, setClearCount);

    expect(setClearCount).toHaveBeenCalledOnce();
    // Verify it passes an updater function that increments
    const updater = setClearCount.mock.calls[0][0] as (n: number) => number;
    expect(updater(0)).toBe(1);
    expect(updater(5)).toBe(6);
  });
});
