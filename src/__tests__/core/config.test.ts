import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../tools/index.js", () => ({
  getToolsSummary: vi.fn().mockReturnValue("\n\nTOOLS_STUB"),
}));

// Prevent CLAUDE.md in the project root from being picked up during tests
vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return { ...actual, existsSync: vi.fn().mockReturnValue(false) };
});

const { DEFAULT_MODEL, BASE_SYSTEM_PROMPT, MAX_TOKENS, buildSystemPrompt } = await import("../../core/config.js");

describe("config constants", () => {
  it("DEFAULT_MODEL is a non-empty string", () => {
    expect(typeof DEFAULT_MODEL).toBe("string");
    expect(DEFAULT_MODEL.length).toBeGreaterThan(0);
  });

  it("MAX_TOKENS is a positive number", () => {
    expect(typeof MAX_TOKENS).toBe("number");
    expect(MAX_TOKENS).toBeGreaterThan(0);
  });

  it("BASE_SYSTEM_PROMPT is a non-empty string", () => {
    expect(typeof BASE_SYSTEM_PROMPT).toBe("string");
    expect(BASE_SYSTEM_PROMPT.length).toBeGreaterThan(0);
  });
});

describe("buildSystemPrompt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses BASE_SYSTEM_PROMPT when no arg given", () => {
    const result = buildSystemPrompt();
    expect(result).toContain(BASE_SYSTEM_PROMPT);
  });

  it("uses custom prompt when provided", () => {
    const result = buildSystemPrompt("custom system");
    expect(result.startsWith("custom system")).toBe(true);
    expect(result).not.toContain(BASE_SYSTEM_PROMPT);
  });

  it("appends getToolsSummary output in both branches", () => {
    expect(buildSystemPrompt()).toContain("TOOLS_STUB");
    expect(buildSystemPrompt("custom")).toContain("TOOLS_STUB");
  });

  it("calls getToolsSummary exactly once per call", async () => {
    const { getToolsSummary } = await import("../../tools/index.js");
    buildSystemPrompt();
    expect(getToolsSummary).toHaveBeenCalledTimes(1);
  });
});
