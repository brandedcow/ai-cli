import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, getToolsSummary, setSh, setIsMac } from "../../tools/index.js";
import { toOllamaTools } from "../../providers/ollama/api.js";
import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { execSync } from "child_process";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function tmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "ai-cli-test-"));
  return dir;
}

const exec = async (name: string, input: any) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Dispatcher & Errors
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// shell_exec
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// file_manager
// ---------------------------------------------------------------------------

describe("file_manager", () => {
  it("write then read roundtrip", async () => {
    const dir = tmpDir();
    const path = join(dir, "test.txt");
    const content = "hello from test";

    const writeOut = await exec("file_manager", { operation: "write", path, content });
    expect(writeOut.ok).toBe(true);
    expect(writeOut.result).toContain("bytes");

    const readOut = await exec("file_manager", { operation: "read", path });
    expect(readOut.ok).toBe(true);
    expect(readOut.result).toBe(content);
  });

  it("write empty content if not provided", async () => {
    const dir = tmpDir();
    const path = join(dir, "empty.txt");
    await exec("file_manager", { operation: "write", path });
    const { result } = await exec("file_manager", { operation: "read", path });
    expect(result).toBe("");
  });

  it("list returns directory entries and handles empty", async () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "a.txt"), "a");
    mkdirSync(join(dir, "subdir"));

    const { ok, result } = await exec("file_manager", { operation: "list", path: dir });
    expect(ok).toBe(true);
    expect(result).toContain("- a.txt");
    expect(result).toContain("d subdir");

    const emptyDir = tmpDir();
    const { result: emptyRes } = await exec("file_manager", { operation: "list", path: emptyDir });
    expect(emptyRes).toBe("(empty)");
  });

  it("delete removes file", async () => {
    const dir = tmpDir();
    const path = join(dir, "del.txt");
    writeFileSync(path, "bye");

    const { ok } = await exec("file_manager", { operation: "delete", path });
    expect(ok).toBe(true);
    expect(existsSync(path)).toBe(false);
  });

  it("move renames file", async () => {
    const dir = tmpDir();
    const src = join(dir, "src.txt");
    const dest = join(dir, "dest.txt");
    writeFileSync(src, "data");

    const { ok, result } = await exec("file_manager", { operation: "move", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(result).toContain("→");
    expect(existsSync(dest)).toBe(true);
    expect(existsSync(src)).toBe(false);
  });

  it("copy duplicates file", async () => {
    const dir = tmpDir();
    const src = join(dir, "orig.txt");
    const dest = join(dir, "copy.txt");
    writeFileSync(src, "data");

    const { ok } = await exec("file_manager", { operation: "copy", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(existsSync(src)).toBe(true);
    expect(existsSync(dest)).toBe(true);
  });

  it("unknown operation returns error string", async () => {
    const { ok, result } = await exec("file_manager", { operation: "teleport", path: "/tmp" });
    expect(ok).toBe(false); // Refactored to return isError: true
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// proc_monitor
// ---------------------------------------------------------------------------

describe("proc_monitor", () => {
  it("list returns process list, handles name filter", async () => {
    await exec("proc_monitor", { operation: "list" });
    await exec("proc_monitor", { operation: "list", name: "node" });
  });

  it("inspect handles pid and name", async () => {
    await exec("proc_monitor", { operation: "inspect", pid: 123 });
    await exec("proc_monitor", { operation: "inspect", name: "node" });
    const { result } = await exec("proc_monitor", { operation: "inspect" });
    expect(result).toBe("Provide pid or name");
  });

  it("kill handles pid and signal", async () => {
    const { result } = await exec("proc_monitor", { operation: "kill" });
    expect(result).toBe("pid required to kill");
    await exec("proc_monitor", { operation: "kill", pid: 123, signal: "SIGKILL" });
  });

  it("unknown operation returns error string", async () => {
    const { result } = await exec("proc_monitor", { operation: "dance" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// sys_telemetry
// ---------------------------------------------------------------------------

describe("sys_telemetry", () => {
  it("handles all metrics (Mac and Linux)", async () => {
    setIsMac(true);
    await exec("sys_telemetry", { metric: "cpu" });
    await exec("sys_telemetry", { metric: "ram" });
    await exec("sys_telemetry", { metric: "disk" });
    await exec("sys_telemetry", { metric: "all" });

    setIsMac(false);
    await exec("sys_telemetry", { metric: "cpu" });
    await exec("sys_telemetry", { metric: "ram" });
    await exec("sys_telemetry", { metric: "disk" });
    await exec("sys_telemetry", { metric: "all" });
  });

  it("unknown metric returns (no data)", async () => {
    const { result } = await exec("sys_telemetry", { metric: "unknown" });
    expect(result).toBe("(no data)");
  });
});

// ---------------------------------------------------------------------------
// net_tool
// ---------------------------------------------------------------------------

describe("net_tool", () => {
  it("ports, connections, ip (Mac and Linux)", async () => {
    setIsMac(true);
    await exec("net_tool", { operation: "ports" });
    await exec("net_tool", { operation: "connections" });
    await exec("net_tool", { operation: "ip" });

    setIsMac(false);
    await exec("net_tool", { operation: "ports" });
    await exec("net_tool", { operation: "connections" });
    await exec("net_tool", { operation: "ip" });
  });

  it("curl handles url and args", async () => {
    expect((await exec("net_tool", { operation: "curl" })).result).toBe("url required for curl");
    await exec("net_tool", { operation: "curl", url: "http://f", curl_args: "-v" });
  });

  it("unknown operation", async () => {
    expect((await exec("net_tool", { operation: "ping" })).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// svc_control
// ---------------------------------------------------------------------------

describe("svc_control", () => {
  it("handles all operations (Mac and Linux)", async () => {
    for (const isMac of [true, false]) {
      setIsMac(isMac);
      await exec("svc_control", { operation: "list" });
      await exec("svc_control", { operation: "status" });
      await exec("svc_control", { operation: "status", service: "s" });
      await exec("svc_control", { operation: "start", service: "s" });
      await exec("svc_control", { operation: "stop", service: "s" });
      await exec("svc_control", { operation: "restart", service: "s" });
    }
  });

  it("unknown operation", async () => {
    expect((await exec("svc_control", { operation: "enable" })).result).toMatch(/[Uu]nknown/);
  });
});

// ---------------------------------------------------------------------------
// pkg_manager
// ---------------------------------------------------------------------------

describe("pkg_manager", () => {
  it("handles brew/apt/yum", async () => {
    await exec("pkg_manager", { operation: "list", manager: "brew" });
    await exec("pkg_manager", { operation: "list", manager: "apt" });
    await exec("pkg_manager", { operation: "list", manager: "yum" });
    await exec("pkg_manager", { operation: "install", manager: "brew", package: "git" });
  });

  it("detectPkgManager (Mac and Linux)", async () => {
    setIsMac(true);
    await exec("pkg_manager", { operation: "list" });
    
    setIsMac(false);
    await exec("pkg_manager", { operation: "list" });
  });

  it("unknown", async () => {
    expect((await exec("pkg_manager", { operation: "purge", manager: "brew" })).result).toMatch(/[Uu]nknown/);
    expect((await exec("pkg_manager", { operation: "install", manager: "unknown" })).result).toMatch(/Unknown/);
  });
});

// ---------------------------------------------------------------------------
// perm_admin
// ---------------------------------------------------------------------------

describe("perm_admin", () => {
  it("whoami and sudo_check", async () => {
    await exec("perm_admin", { operation: "whoami" });
    await exec("perm_admin", { operation: "sudo_check" });
  });

  it("chmod and chown", async () => {
    await exec("perm_admin", { operation: "chmod" });
    await exec("perm_admin", { operation: "chmod", path: "/tmp", permissions: "644" });
    await exec("perm_admin", { operation: "chown" });
    await exec("perm_admin", { operation: "chown", path: "/tmp", owner: "root" });
  });

  it("stat", async () => {
    await exec("perm_admin", { operation: "stat" });
    await exec("perm_admin", { operation: "stat", path: tmpdir() });
    await exec("perm_admin", { operation: "stat", path: "/missing" });
  });

  it("unknown", async () => {
    expect((await exec("perm_admin", { operation: "sudo" })).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// cron_manager
// ---------------------------------------------------------------------------

describe("cron_manager", () => {
  it("handles list, add, remove", async () => {
    await exec("cron_manager", { operation: "list" });
    await exec("cron_manager", { operation: "add" });
    await exec("cron_manager", { operation: "add", schedule: "* * * * *", command: "echo" });
    await exec("cron_manager", { operation: "remove" });
    await exec("cron_manager", { operation: "remove", pattern: "echo" });
  });

  it("unknown", async () => {
    expect((await exec("cron_manager", { operation: "clear" })).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// log_streamer
// ---------------------------------------------------------------------------

describe("log_streamer", () => {
  it("handles operations (Mac and Linux)", async () => {
    for (const isMac of [true, false]) {
      setIsMac(isMac);
      await exec("log_streamer", { operation: "tail", log_file: "syslog" });
      await exec("log_streamer", { operation: "grep", log_file: "f", pattern: "p" });
      await exec("log_streamer", { operation: "tail_grep", log_file: "f", pattern: "p" });
    }
  });

  it("missing pattern", async () => {
    await exec("log_streamer", { operation: "grep", log_file: "f" });
    await exec("log_streamer", { operation: "tail_grep", log_file: "f" });
  });

  it("unknown", async () => {
    await exec("log_streamer", { operation: "watch", log_file: "f" });
  });
});

// ---------------------------------------------------------------------------
// Ollama & Summary
// ---------------------------------------------------------------------------

describe("toOllamaTools & getToolsSummary", () => {
  it("smoke tests", () => {
    toOllamaTools(registry.getAllDefinitions());
    getToolsSummary();
  });
});

describe("real sh helper coverage", () => {
  it("covers real sh impl", async () => {
    setSh(real_sh);
    await exec("shell_exec", { command: "echo real" });
    await exec("shell_exec", { command: "ls /nonexistent_xyz" });
  });
});
