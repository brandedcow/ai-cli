import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

const mockPs = `USER PID %CPU COMMAND
root 1   0.0 /sbin/init
chriskang 123 1.2 node server.js
chriskang 456 0.5 grep -i node`;

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe((cmd, _args) => {
    if (cmd === "ps") return { stdout: mockPs, stderr: "", exitCode: 0 };
    return { stdout: "", stderr: "", exitCode: 0 };
  });
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("proc_monitor", () => {
  it("list returns full ps output", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "list" });
    expect(ok).toBe(true);
    expect(result).toContain("node server.js");
  });

  it("list filters by name in JS (no shell injection)", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "list", name: "node" });
    expect(ok).toBe(true);
    expect(result).toContain("node server.js");
    // Header should be preserved
    expect(result).toContain("USER PID");
  });

  it("inspect handles pid", async () => {
    const { ok } = await exec("proc_monitor", { operation: "inspect", pid: 123 });
    expect(ok).toBe(true);
  });

  it("inspect handles name", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "inspect", name: "node" });
    expect(ok).toBe(true);
    expect(result).toContain("node server.js");
  });

  it("inspect requires pid or name", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "inspect" });
    expect(ok).toBe(false);
    expect(result).toBe("Provide pid or name");
  });

  it("kill requires pid", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "kill" });
    expect(ok).toBe(false);
    expect(result).toBe("pid required to kill");
  });

  it("kill accepts valid signals", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "", stderr: "", exitCode: 0 }; });
    await exec("proc_monitor", { operation: "kill", pid: 123, signal: "SIGKILL" });
    expect(calls[0][0]).toBe("kill");
    expect(calls[0][1]).toContain("-SIGKILL");
    expect(calls[0][1]).toContain("123");
  });

  it("kill rejects invalid signal", async () => {
    const { ok, result } = await exec("proc_monitor", { operation: "kill", pid: 123, signal: "EVIL; rm -rf /" });
    expect(ok).toBe(false);
    expect(result).toContain("Invalid signal");
  });

  it("kill defaults to SIGTERM", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "", stderr: "", exitCode: 0 }; });
    await exec("proc_monitor", { operation: "kill", pid: 42 });
    expect(calls[0][1]).toContain("-SIGTERM");
  });

  it("unknown operation returns error string", async () => {
    const { result } = await exec("proc_monitor", { operation: "dance" });
    expect(result).toContain("Unknown operation");
  });

  it("list returns error when ps fails", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "ps failed", exitCode: 1 }));
    const { ok, result } = await exec("proc_monitor", { operation: "list" });
    expect(ok).toBe(false);
    expect(result).toContain("ps failed");
  });

  it("inspect pid: handles empty stdout", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "", exitCode: 0 }));
    const { result } = await exec("proc_monitor", { operation: "inspect", pid: 999 });
    expect(result).toBe("(no process)");
  });

  it("inspect name: error when ps fails", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "ps error", exitCode: 1 }));
    const { ok, result } = await exec("proc_monitor", { operation: "inspect", name: "node" });
    expect(ok).toBe(false);
    expect(result).toContain("ps error");
  });

  it("surfaces system-level spawnSafe error as isError:true", async () => {
    setSpawnSafe(() => { throw new Error("ENOENT: ps not found"); });
    const { ok, result } = await exec("proc_monitor", { operation: "list" });
    expect(ok).toBe(false);
    expect(result).toContain("ENOENT");
  });
});
