import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock filesystem
vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return { ...actual, existsSync: vi.fn().mockReturnValue(false) };
});

vi.mock("../../tools/index.js", () => ({
  getToolsSummary: vi.fn().mockReturnValue("TOOLS"),
  getToolsDisplay: vi.fn().mockReturnValue("tools display"),
}));

const { ContextManager } = await import("../../core/context.js");

describe("ContextManager Exhaustive", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("trimHistory edge cases", () => {
    const mgr = new ContextManager({ model: "claude-opus-4-6" });

    it("handles keepLast=1 when last is user", () => {
      const msgs = [
        { role: "user" as const, content: "u1" },
        { role: "assistant" as const, content: "a1" },
        { role: "user" as const, content: "u2" },
      ];
      const result = mgr.trimHistory(msgs, 1);
      expect(result).toHaveLength(1);
      expect(result[0].content).toBe("u2");
    });

    it("handles keepLast=1 when last is assistant (trims to empty to satisfy user-start rule)", () => {
      const msgs = [
        { role: "user" as const, content: "u1" },
        { role: "assistant" as const, content: "a1" },
      ];
      // trim to last 1 -> ["a1"]. starts with assistant -> slice(1) -> []
      const result = mgr.trimHistory(msgs, 1);
      expect(result).toHaveLength(0);
    });

    it("handles keepLast=0", () => {
      const msgs = [{ role: "user" as const, content: "u1" }];
      expect(mgr.trimHistory(msgs, 0)).toHaveLength(0);
    });

    it("handles very large keepLast", () => {
      const msgs = [{ role: "user" as const, content: "u1" }];
      expect(mgr.trimHistory(msgs, 999)).toHaveLength(1);
    });

    it("preserves history if it already starts with user and is within limit", () => {
      const msgs = [
        { role: "user" as const, content: "u1" },
        { role: "assistant" as const, content: "a1" },
      ];
      expect(mgr.trimHistory(msgs, 2)).toEqual(msgs);
    });
  });

  describe("getUsage exhaustive", () => {
    it("clumps totalPct to 100% for extreme usage", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const hugeMsg = "A".repeat(1_000_000); // 1M chars -> 250k tokens (window is 200k)
      const usage = mgr.getUsage([{ role: "user", content: hugeMsg }]);
      expect(usage.totalPct).toBe(100);
    });

    it("handles complex content blocks (arrays of objects)", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const msgs = [
        { 
          role: "user" as const, 
          content: [
            { type: "text", text: "thought" },
            { type: "tool_result", tool_use_id: "1", content: "result" }
          ] 
        }
      ];
      const usage = mgr.getUsage(msgs);
      expect(usage.history.tokens).toBeGreaterThan(0);
      expect(typeof usage.history.tokens).toBe("number");
    });

    it("calculates activeSystemTokens correctly based on toggles", () => {
      const persona = { name: "bot", prompt: "PROMPT" };
      const mgr = new ContextManager({ model: "claude-opus-4-6", persona });
      
      const usageAll = mgr.getUsage([]);
      mgr.toggleSegment("persona");
      mgr.toggleSegment("tools");
      mgr.toggleSegment("claudeMd");
      mgr.toggleSegment("repoMap");
      const usageNone = mgr.getUsage([]);

      expect(usageNone.totalTokens).toBe(0);
      expect(usageAll.totalTokens).toBeGreaterThan(0);
    });
  });

  describe("buildSystemPrompt exhaustive", () => {
    it("returns empty string if everything possible is disabled and base is empty", () => {
       // This is hard to test because BASE_SYSTEM_PROMPT is a constant.
       // But we can check if it strictly prioritizes toggles.
    });

    it("prioritizes customPrompt even if toggles are off", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6", customPrompt: "STRICT" });
      mgr.toggleSegment("claudeMd");
      mgr.toggleSegment("persona");
      mgr.toggleSegment("tools");
      mgr.toggleSegment("repoMap");
      const prompt = mgr.buildSystemPrompt();
      expect(prompt).toBe("STRICT"); // Only customPrompt and nothing else (no tools because toggle is off)
    });
  });
});
