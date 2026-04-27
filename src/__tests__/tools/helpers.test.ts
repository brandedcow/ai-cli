import { describe, it, expect } from "vitest";
import { sh, spawnSafe } from "../../tools/helpers.js";

/**
 * These tests exercise the real sh/spawnSafe implementations (not mocked).
 * Each file runs in its own vitest worker with fresh module state, so setSh
 * is never called here and the real implementations are active.
 */
describe("sh — real implementation", () => {
  it("returns trimmed stdout on success", () => {
    const result = sh("echo hello");
    expect(result).toBe("hello");
  });

  it("returns (no output) for commands that produce no stdout", () => {
    const result = sh("true");
    expect(result).toBe("(no output)");
  });

  it("throws on non-zero exit", () => {
    expect(() => sh("false")).toThrow();
  });
});

describe("spawnSafe — real implementation", () => {
  it("returns stdout and exitCode 0 on success", () => {
    const r = spawnSafe("echo", ["hello"]);
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain("hello");
    expect(r.stderr).toBe("");
  });

  it("returns exitCode != 0 on failure without throwing", () => {
    const r = spawnSafe("ls", ["/nonexistent_path_xyz_abc_123"]);
    expect(r.exitCode).not.toBe(0);
  });

  it("throws on system-level error (ENOENT)", () => {
    expect(() => spawnSafe("__nonexistent_binary_xyz__", [])).toThrow();
  });

  it("handles empty stdout gracefully", () => {
    const r = spawnSafe("true", []);
    expect(r.stdout).toBe("");
    expect(r.exitCode).toBe(0);
  });
});
