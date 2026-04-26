import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";
import { execSync } from "child_process";

const real_sh = (cmd: string, timeout = 15000): string => {
  try {
    const out = execSync(cmd, { timeout, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    return out.trim() || "(no output)";
  } catch (err: unknown) {
    const e = err as { stderr?: Buffer; stdout?: Buffer; message?: string };
    const stderr = e.stderr?.toString().trim();
    const stdout = e.stdout?.toString().trim();
    return [stderr, stdout].filter(Boolean).join("\n") || e.message || String(err);
  }
};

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

describe("shell_exec", () => {
  it("runs command and returns output", async () => {
    const { ok, result } = await exec("shell_exec", { command: "echo hello" });
    expect(ok).toBe(true);
    expect(result).toBe("MOCK OUT: echo hello");
  });

  it("returns error on failure", async () => {
    setSh(() => { throw new Error("spawn error"); });
    const { ok, result } = await exec("shell_exec", { command: "fail" });
    expect(ok).toBe(false);
    expect(result).toBe("spawn error");
  });
});

describe("real sh helper coverage", () => {
  it("covers real sh impl", async () => {
    setSh(real_sh);
    await exec("shell_exec", { command: "echo real" });
    await exec("shell_exec", { command: "ls /nonexistent_xyz" });
  });
});
