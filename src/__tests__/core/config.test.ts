import { describe, it, expect, vi } from "vitest";

// Prevent CLAUDE.md in the project root from being picked up during tests
vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return { ...actual, existsSync: vi.fn().mockReturnValue(false) };
});

const { DEFAULT_MODEL, BASE_SYSTEM_PROMPT, MAX_TOKENS } = await import("../../core/config.js");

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
