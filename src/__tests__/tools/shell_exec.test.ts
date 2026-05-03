import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";
import { execSync } from "child_process";

// Simulates the real sh impl (throws on non-zero) for coverage purposes
const real_sh = (cmd: string, timeout = 15000): string => {
  const out = execSync(cmd, { timeout, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  return out.trim() || "(no output)";
};

const exec = async (name: string, input: Record<string, unknown>) => {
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

describe("run_shell_command", () => {
  it("runs command and returns output", async () => {
    const { ok, result } = await exec("run_shell_command", { command: "echo hello" });
    expect(ok).toBe(true);
    expect(result).toBe("MOCK OUT: echo hello");
  });

  it("returns error when sh throws (non-zero exit)", async () => {
    setSh(() => { throw new Error("spawn error"); });
    const { ok, result } = await exec("run_shell_command", { command: "fail" });
    expect(ok).toBe(false);
    expect(result).toBe("spawn error");
  });

  it("extracts stderr from execSync error", async () => {
    setSh(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- extending Error with stderr/stdout buffers for test
      const err = new Error("Command failed") as any;
      err.stderr = Buffer.from("error: something went wrong");
      err.stdout = Buffer.from("");
      throw err;
    });
    const { ok, result } = await exec("run_shell_command", { command: "bad-cmd" });
    expect(ok).toBe(false);
    expect(result).toContain("error: something went wrong");
  });
});

describe("real sh helper coverage", () => {
  it("covers real sh impl success path", async () => {
    setSh(real_sh);
    const { ok, result } = await exec("run_shell_command", { command: "echo real" });
    expect(ok).toBe(true);
    expect(result).toBe("real");
  });

  it("covers real sh impl failure path", async () => {
    setSh(real_sh);
    const { ok } = await exec("run_shell_command", { command: "ls /nonexistent_xyz_abc" });
    expect(ok).toBe(false);
  });
});
