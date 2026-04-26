import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: any) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("executeTool — dispatcher", () => {
  it("returns { ok, result } shape", async () => {
    const out = await exec("shell_exec", { command: "echo hi" });
    expect(out).toHaveProperty("ok");
    expect(out).toHaveProperty("result");
  });

  it("ok is boolean, result is string", async () => {
    const { ok, result } = await exec("shell_exec", { command: "echo hi" });
    expect(typeof ok).toBe("boolean");
    expect(typeof result).toBe("string");
  });

  it("unknown tool returns ok:false", async () => {
    const { ok, result } = await exec("nonexistent_tool", {});
    expect(ok).toBe(false);
    expect(result).toMatch(/unknown tool/i);
  });

  it("catches errors and returns ok:false", async () => {
    const { ok, result } = await exec("file_manager", { operation: "read", path: 123 as any });
    expect(ok).toBe(false);
    expect(result).toBeDefined();
  });
});
