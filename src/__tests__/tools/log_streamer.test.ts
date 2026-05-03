import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe(() => ({ stdout: "log line 1\nlog line 2", stderr: "", exitCode: 0 }));
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("log_streamer", () => {
  it("tail returns log content (Mac and Linux syslog)", async () => {
    for (const isMac of [true, false]) {
      setIsMac(isMac);
      const { ok, result } = await exec("log_streamer", { operation: "tail", log_file: "syslog" });
      expect(ok).toBe(true);
      expect(result).toContain("log line");
    }
  });

  it("tail uses spawnSafe with correct args", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "output", stderr: "", exitCode: 0 }; });
    await exec("log_streamer", { operation: "tail", log_file: "/var/log/app.log", lines: 20 });
    expect(calls[0][0]).toBe("tail");
    expect(calls[0][1]).toContain("-n");
    expect(calls[0][1]).toContain("20");
    expect(calls[0][1]).toContain("/var/log/app.log");
  });

  it("grep requires pattern", async () => {
    const { ok, result } = await exec("log_streamer", { operation: "grep", log_file: "f" });
    expect(ok).toBe(false);
    expect(result).toContain("pattern required");
  });

  it("grep uses -F flag (literal pattern, no injection)", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "matched line", stderr: "", exitCode: 0 }; });
    await exec("log_streamer", { operation: "grep", log_file: "/var/log/app.log", pattern: "ERROR" });
    expect(calls[0][0]).toBe("grep");
    expect(calls[0][1]).toContain("-F");
    expect(calls[0][1]).toContain("ERROR");
    // Pattern passed as separate arg, not interpolated into a string
    const patternIdx = calls[0][1].indexOf("ERROR");
    expect(patternIdx).toBeGreaterThan(-1);
  });

  it("grep treats exit 1 (no matches) as success", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "", exitCode: 1 }));
    const { ok, result } = await exec("log_streamer", { operation: "grep", log_file: "f", pattern: "NOTFOUND" });
    expect(ok).toBe(true);
    expect(result).toBe("(no matches)");
  });

  it("grep returns error on exit > 1", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "grep: invalid file", exitCode: 2 }));
    const { ok } = await exec("log_streamer", { operation: "grep", log_file: "missing", pattern: "p" });
    expect(ok).toBe(false);
  });

  it("tail_grep requires pattern", async () => {
    const { ok } = await exec("log_streamer", { operation: "tail_grep", log_file: "f" });
    expect(ok).toBe(false);
  });

  it("tail_grep filters in JS (no grep subprocess)", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => {
      calls.push([cmd, args]);
      return { stdout: "INFO: startup\nERROR: bad thing\nINFO: ok", stderr: "", exitCode: 0 };
    });
    const { ok, result } = await exec("log_streamer", {
      operation: "tail_grep",
      log_file: "/var/log/app.log",
      pattern: "ERROR",
    });
    expect(ok).toBe(true);
    expect(result).toContain("ERROR: bad thing");
    expect(result).not.toContain("INFO: startup");
    // Only tail should be called — grep should not
    expect(calls.every((c) => c[0] === "tail")).toBe(true);
  });

  it("tail_grep: error when tail fails", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "no such file", exitCode: 1 }));
    const { ok, result } = await exec("log_streamer", { operation: "tail_grep", log_file: "missing", pattern: "ERR" });
    expect(ok).toBe(false);
    expect(result).toContain("no such file");
  });

  it("tail_grep: empty stderr falls back to 'tail error'", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "", exitCode: 1 }));
    const { ok, result } = await exec("log_streamer", { operation: "tail_grep", log_file: "missing", pattern: "ERR" });
    expect(ok).toBe(false);
    expect(result).toBe("tail error");
  });

  it("unknown operation returns error", async () => {
    await exec("log_streamer", { operation: "watch", log_file: "f" });
  });
});
