import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe(() => ({ stdout: "", stderr: "", exitCode: 0 }));
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cron_manager", () => {
  it("list returns crontab content", async () => {
    setSpawnSafe(() => ({ stdout: "0 * * * * echo hello", stderr: "", exitCode: 0 }));
    const { ok, result } = await exec("cron_manager", { operation: "list" });
    expect(ok).toBe(true);
    expect(result).toBe("0 * * * * echo hello");
  });

  it("list returns (no crontab) when crontab -l fails", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "no crontab for user", exitCode: 1 }));
    const { ok, result } = await exec("cron_manager", { operation: "list" });
    expect(ok).toBe(true);
    expect(result).toBe("(no crontab)");
  });

  it("add requires schedule and command", async () => {
    const { ok, result } = await exec("cron_manager", { operation: "add" });
    expect(ok).toBe(false);
    expect(result).toContain("schedule and command required");
  });

  it("add builds entry and installs crontab via temp file", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => {
      calls.push([cmd, args]);
      // First call: crontab -l (list); second call: crontab <tmpfile>
      return { stdout: "", stderr: "", exitCode: cmd === "crontab" && args[0] === "-l" ? 1 : 0 };
    });
    const { ok, result } = await exec("cron_manager", {
      operation: "add",
      schedule: "0 * * * *",
      command: "echo hello",
    });
    expect(ok).toBe(true);
    expect(result).toContain("Added cron entry: 0 * * * * echo hello");
    // Second crontab call should pass a file path, not echo via shell
    const installCall = calls.find((c) => c[0] === "crontab" && c[1][0] !== "-l");
    expect(installCall).toBeDefined();
    expect(installCall![1][0]).not.toBe("-l");
  });

  it("remove requires pattern", async () => {
    const { ok, result } = await exec("cron_manager", { operation: "remove" });
    expect(ok).toBe(false);
    expect(result).toContain("pattern required");
  });

  it("remove returns (no crontab) when crontab is empty", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "no crontab", exitCode: 1 }));
    const { ok, result } = await exec("cron_manager", { operation: "remove", pattern: "echo" });
    expect(ok).toBe(true);
    expect(result).toBe("(no crontab)");
  });

  it("remove filters lines in JS without shell grep", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => {
      calls.push([cmd, args]);
      if (args[0] === "-l") {
        return { stdout: "0 * * * * echo hello\n1 * * * * curl example.com", stderr: "", exitCode: 0 };
      }
      return { stdout: "", stderr: "", exitCode: 0 };
    });
    const { ok } = await exec("cron_manager", { operation: "remove", pattern: "echo" });
    expect(ok).toBe(true);
    // grep should never be called
    expect(calls.every((c) => c[0] !== "grep")).toBe(true);
  });

  it("add returns error when crontab install fails", async () => {
    setSpawnSafe((_cmd, args) => {
      if (args[0] === "-l") return { stdout: "", stderr: "", exitCode: 1 };
      // crontab <tmpfile> fails
      return { stdout: "", stderr: "permission denied", exitCode: 1 };
    });
    const { ok, result } = await exec("cron_manager", {
      operation: "add",
      schedule: "* * * * *",
      command: "echo hello",
    });
    expect(ok).toBe(false);
    expect(result).toContain("permission denied");
  });

  it("remove returns error when crontab install fails", async () => {
    setSpawnSafe((_cmd, args) => {
      if (args[0] === "-l") return { stdout: "* * * * * echo hi", stderr: "", exitCode: 0 };
      return { stdout: "", stderr: "permission denied", exitCode: 1 };
    });
    const { ok, result } = await exec("cron_manager", { operation: "remove", pattern: "echo" });
    expect(ok).toBe(false);
    expect(result).toContain("permission denied");
  });

  it("unknown operation returns error", async () => {
    expect((await exec("cron_manager", { operation: "clear" })).result).toContain("Unknown operation");
  });
});
