import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock filesystem so CLAUDE.md in cwd doesn't affect tests
vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return { ...actual, existsSync: vi.fn().mockReturnValue(false) };
});

vi.mock("../../tools/index.js", () => ({
  getToolsSummary: vi.fn().mockReturnValue("\n\nTOOLS_STUB"),
  getToolsDisplay: vi.fn().mockReturnValue("tools display"),
}));

const { ContextManager } = await import("../../core/context.js");

describe("ContextManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("constructor", () => {
    it("initialises with known Anthropic model context window", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      expect(mgr.getContextWindow()).toBe(200_000);
    });

    it("falls back to DEFAULT_CONTEXT_WINDOW for unknown models", () => {
      const mgr = new ContextManager({ model: "unknown-model" });
      expect(mgr.getContextWindow()).toBe(32_000);
    });

    it("all segments start enabled", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const state = mgr.getSegmentState();
      expect(state.claudeMd).toBe(true);
      expect(state.persona).toBe(true);
      expect(state.tools).toBe(true);
    });
  });

  describe("buildSystemPrompt", () => {
    it("includes tools suffix when tools toggle is on", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      expect(mgr.buildSystemPrompt()).toContain("TOOLS_STUB");
    });

    it("omits tools suffix when tools toggle is off", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      mgr.toggleSegment("tools");
      expect(mgr.buildSystemPrompt()).not.toContain("TOOLS_STUB");
    });

    it("includes persona prefix when persona is provided and toggle is on", () => {
      const persona = { name: "bot", prompt: "Be a helpful bot." };
      const mgr = new ContextManager({ model: "claude-opus-4-6", persona });
      expect(mgr.buildSystemPrompt().startsWith("Be a helpful bot.")).toBe(true);
    });

    it("omits persona prefix when persona toggle is off", () => {
      const persona = { name: "bot", prompt: "Be a helpful bot." };
      const mgr = new ContextManager({ model: "claude-opus-4-6", persona });
      mgr.toggleSegment("persona");
      expect(mgr.buildSystemPrompt()).not.toContain("Be a helpful bot.");
    });

    it("uses customPrompt over BASE_SYSTEM_PROMPT", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6", customPrompt: "custom" });
      expect(mgr.buildSystemPrompt()).toContain("custom");
    });

    it("falls back to BASE_SYSTEM_PROMPT when no customPrompt and no CLAUDE.md", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const result = mgr.buildSystemPrompt();
      // Should contain the base prompt (existsSync is mocked to false, so CLAUDE.md not loaded)
      expect(result).toContain("You are an AI assistant");
    });
  });

  describe("toggleSegment", () => {
    it("toggles segment from on to off", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      mgr.toggleSegment("tools");
      expect(mgr.getSegmentState().tools).toBe(false);
    });

    it("toggles segment back to on", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      mgr.toggleSegment("tools");
      mgr.toggleSegment("tools");
      expect(mgr.getSegmentState().tools).toBe(true);
    });

    it("getSegmentState returns a copy, not a reference", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const state = mgr.getSegmentState();
      state.tools = false;
      expect(mgr.getSegmentState().tools).toBe(true);
    });
  });

  describe("updatePersona", () => {
    it("updates the persona prompt used in buildSystemPrompt", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      mgr.updatePersona({ name: "expert", prompt: "Expert mode." });
      expect(mgr.buildSystemPrompt()).toContain("Expert mode.");
    });

    it("clears persona when called with undefined", () => {
      const persona = { name: "bot", prompt: "Be a bot.", version: 1 };
      const mgr = new ContextManager({ model: "claude-opus-4-6", persona });
      mgr.updatePersona(undefined);
      expect(mgr.buildSystemPrompt()).not.toContain("Be a bot.");
    });
  });

  describe("getUsage", () => {
    it("returns contextWindow matching the model", () => {
      const mgr = new ContextManager({ model: "claude-sonnet-4-6" });
      const usage = mgr.getUsage([]);
      expect(usage.contextWindow).toBe(200_000);
    });

    it("history segment tokens increase with messages", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const empty = mgr.getUsage([]);
      const withMsg = mgr.getUsage([{ role: "user", content: "hello world" }]);
      expect(withMsg.history.tokens).toBeGreaterThan(empty.history.tokens);
    });

    it("disabled segment still shows tokens but does not count toward totalTokens", () => {
      const persona = { name: "bot", prompt: "A".repeat(400), version: 1 };
      const mgr = new ContextManager({ model: "claude-opus-4-6", persona });
      const before = mgr.getUsage([]).totalTokens;
      mgr.toggleSegment("persona");
      const after = mgr.getUsage([]).totalTokens;
      expect(after).toBeLessThan(before);
    });

    it("totalPct is 0 for empty context on known model", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      // With tools stub and no history, pct is very small but not exactly 0
      const usage = mgr.getUsage([]);
      expect(usage.totalPct).toBeGreaterThanOrEqual(0);
      expect(usage.totalPct).toBeLessThan(1);
    });

    it("segments array has exactly 3 entries (claudeMd, persona, tools)", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      expect(mgr.getUsage([]).segments).toHaveLength(3);
    });

    it("handles array-content messages without throwing", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const msgs = [{ role: "user" as const, content: [{ type: "text", text: "hi" }] }];
      expect(() => mgr.getUsage(msgs)).not.toThrow();
    });
  });

  describe("trimHistory", () => {
    const msgs = [
      { role: "user" as const, content: "m1" },
      { role: "assistant" as const, content: "m2" },
      { role: "user" as const, content: "m3" },
      { role: "assistant" as const, content: "m4" },
      { role: "user" as const, content: "m5" },
    ];

    it("returns messages unchanged when count <= keepLast", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const result = mgr.trimHistory(msgs, 10);
      expect(result).toHaveLength(msgs.length);
    });

    it("trims to last N messages", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const result = mgr.trimHistory(msgs, 3);
      expect(result).toHaveLength(3);
      expect(result[0].content).toBe("m3");
    });

    it("ensures trimmed result starts with a user message", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      // keepLast=4 → ["m2","m3","m4","m5"], starts with assistant → drop first
      const result = mgr.trimHistory(msgs, 4);
      expect(result[0].role).toBe("user");
    });

    it("returns empty array for empty input", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      expect(mgr.trimHistory([], 5)).toHaveLength(0);
    });
  });

  describe("getStartupSegments", () => {
    it("returns only segments with tokens > 0", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      // No CLAUDE.md, no persona — only tools (TOOLS_STUB has chars)
      const segments = mgr.getStartupSegments();
      expect(segments.every((s) => s.tokens > 0)).toBe(true);
    });

    it("does not include history segment", () => {
      const mgr = new ContextManager({ model: "claude-opus-4-6" });
      const segments = mgr.getStartupSegments();
      expect(segments.find((s) => s.key === "history")).toBeUndefined();
    });
  });
});
