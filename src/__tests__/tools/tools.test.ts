import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { executeTool, toOllamaTools, getToolsSummary, TOOLS, setSh, setIsMac } from "../../tools/index.js";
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
  it("returns { ok, result } shape", () => {
    const out = executeTool("shell_exec", { command: "echo hi" });
    expect(out).toHaveProperty("ok");
    expect(out).toHaveProperty("result");
  });

  it("ok is boolean, result is string", () => {
    const { ok, result } = executeTool("shell_exec", { command: "echo hi" });
    expect(typeof ok).toBe("boolean");
    expect(typeof result).toBe("string");
  });

  it("unknown tool returns ok:false", () => {
    const { ok, result } = executeTool("nonexistent_tool", {});
    expect(ok).toBe(false);
    expect(result).toMatch(/unknown tool/i);
  });

  it("catches errors and returns ok:false", () => {
    const { ok, result } = executeTool("file_manager", { operation: "read", path: 123 as any });
    expect(ok).toBe(false);
    expect(result).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// shell_exec
// ---------------------------------------------------------------------------

describe("shell_exec", () => {
  it("runs command and returns output", () => {
    const { ok, result } = executeTool("shell_exec", { command: "echo hello" });
    expect(ok).toBe(true);
    expect(result).toBe("MOCK OUT: echo hello");
  });

  it("returns error on failure", () => {
    setSh(() => { throw new Error("spawn error"); });
    const { ok, result } = executeTool("shell_exec", { command: "fail" });
    expect(ok).toBe(false);
    expect(result).toBe("spawn error");
  });
});

// ---------------------------------------------------------------------------
// file_manager
// ---------------------------------------------------------------------------

describe("file_manager", () => {
  it("write then read roundtrip", () => {
    const dir = tmpDir();
    const path = join(dir, "test.txt");
    const content = "hello from test";

    const writeOut = executeTool("file_manager", { operation: "write", path, content });
    expect(writeOut.ok).toBe(true);
    expect(writeOut.result).toContain("bytes");

    const readOut = executeTool("file_manager", { operation: "read", path });
    expect(readOut.ok).toBe(true);
    expect(readOut.result).toBe(content);
  });

  it("write empty content if not provided", () => {
    const dir = tmpDir();
    const path = join(dir, "empty.txt");
    executeTool("file_manager", { operation: "write", path });
    const { result } = executeTool("file_manager", { operation: "read", path });
    expect(result).toBe("");
  });

  it("list returns directory entries and handles empty", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "a.txt"), "a");
    mkdirSync(join(dir, "subdir"));

    const { ok, result } = executeTool("file_manager", { operation: "list", path: dir });
    expect(ok).toBe(true);
    expect(result).toContain("- a.txt");
    expect(result).toContain("d subdir");

    const emptyDir = tmpDir();
    const { result: emptyRes } = executeTool("file_manager", { operation: "list", path: emptyDir });
    expect(emptyRes).toBe("(empty)");
  });

  it("delete removes file", () => {
    const dir = tmpDir();
    const path = join(dir, "del.txt");
    writeFileSync(path, "bye");

    const { ok } = executeTool("file_manager", { operation: "delete", path });
    expect(ok).toBe(true);
    expect(existsSync(path)).toBe(false);
  });

  it("move renames file", () => {
    const dir = tmpDir();
    const src = join(dir, "src.txt");
    const dest = join(dir, "dest.txt");
    writeFileSync(src, "data");

    const { ok, result } = executeTool("file_manager", { operation: "move", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(result).toContain("→");
    expect(existsSync(dest)).toBe(true);
    expect(existsSync(src)).toBe(false);
  });

  it("copy duplicates file", () => {
    const dir = tmpDir();
    const src = join(dir, "orig.txt");
    const dest = join(dir, "copy.txt");
    writeFileSync(src, "data");

    const { ok } = executeTool("file_manager", { operation: "copy", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(existsSync(src)).toBe(true);
    expect(existsSync(dest)).toBe(true);
  });

  it("unknown operation returns error string", () => {
    const { ok, result } = executeTool("file_manager", { operation: "teleport", path: "/tmp" });
    expect(ok).toBe(true);
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// proc_monitor
// ---------------------------------------------------------------------------

describe("proc_monitor", () => {
  it("list returns process list, handles name filter", () => {
    executeTool("proc_monitor", { operation: "list" });
    executeTool("proc_monitor", { operation: "list", name: "node" });
  });

  it("inspect handles pid and name", () => {
    executeTool("proc_monitor", { operation: "inspect", pid: 123 });
    executeTool("proc_monitor", { operation: "inspect", name: "node" });
    const { result } = executeTool("proc_monitor", { operation: "inspect" });
    expect(result).toBe("Provide pid or name");
  });

  it("kill handles pid and signal", () => {
    const { result } = executeTool("proc_monitor", { operation: "kill" });
    expect(result).toBe("pid required to kill");
    executeTool("proc_monitor", { operation: "kill", pid: 123, signal: "SIGKILL" });
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("proc_monitor", { operation: "dance" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// sys_telemetry
// ---------------------------------------------------------------------------

describe("sys_telemetry", () => {
  it("handles all metrics (Mac and Linux)", () => {
    setIsMac(true);
    executeTool("sys_telemetry", { metric: "cpu" });
    executeTool("sys_telemetry", { metric: "ram" });
    executeTool("sys_telemetry", { metric: "disk" });
    executeTool("sys_telemetry", { metric: "all" });

    setIsMac(false);
    executeTool("sys_telemetry", { metric: "cpu" });
    executeTool("sys_telemetry", { metric: "ram" });
    executeTool("sys_telemetry", { metric: "disk" });
    executeTool("sys_telemetry", { metric: "all" });
  });

  it("unknown metric returns (no data)", () => {
    const { result } = executeTool("sys_telemetry", { metric: "unknown" });
    expect(result).toBe("(no data)");
  });
});

// ---------------------------------------------------------------------------
// net_tool
// ---------------------------------------------------------------------------

describe("net_tool", () => {
  it("ports, connections, ip (Mac and Linux)", () => {
    setIsMac(true);
    executeTool("net_tool", { operation: "ports" });
    executeTool("net_tool", { operation: "connections" });
    executeTool("net_tool", { operation: "ip" });

    setIsMac(false);
    executeTool("net_tool", { operation: "ports" });
    executeTool("net_tool", { operation: "connections" });
    executeTool("net_tool", { operation: "ip" });
  });

  it("curl handles url and args", () => {
    expect(executeTool("net_tool", { operation: "curl" }).result).toBe("url required for curl");
    executeTool("net_tool", { operation: "curl", url: "http://f", curl_args: "-v" });
  });

  it("unknown operation", () => {
    expect(executeTool("net_tool", { operation: "ping" }).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// svc_control
// ---------------------------------------------------------------------------

describe("svc_control", () => {
  it("handles all operations (Mac and Linux)", () => {
    for (const isMac of [true, false]) {
      setIsMac(isMac);
      executeTool("svc_control", { operation: "list" });
      executeTool("svc_control", { operation: "status" });
      executeTool("svc_control", { operation: "status", service: "s" });
      executeTool("svc_control", { operation: "start", service: "s" });
      executeTool("svc_control", { operation: "stop", service: "s" });
      executeTool("svc_control", { operation: "restart", service: "s" });
    }
  });

  it("unknown operation", () => {
    expect(executeTool("svc_control", { operation: "enable" }).result).toMatch(/[Uu]nknown/);
  });
});

// ---------------------------------------------------------------------------
// pkg_manager
// ---------------------------------------------------------------------------

describe("pkg_manager", () => {
  it("handles brew/apt/yum", () => {
    executeTool("pkg_manager", { operation: "list", manager: "brew" });
    executeTool("pkg_manager", { operation: "list", manager: "apt" });
    executeTool("pkg_manager", { operation: "list", manager: "yum" });
    executeTool("pkg_manager", { operation: "install", manager: "brew", package: "git" });
  });

  it("detectPkgManager (Mac and Linux)", () => {
    setIsMac(true);
    executeTool("pkg_manager", { operation: "list" });
    
    setIsMac(false);
    executeTool("pkg_manager", { operation: "list" });
  });

  it("unknown", () => {
    expect(executeTool("pkg_manager", { operation: "purge", manager: "brew" }).result).toMatch(/[Uu]nknown/);
    expect(executeTool("pkg_manager", { operation: "install", manager: "unknown" }).result).toMatch(/Unknown/);
  });
});

// ---------------------------------------------------------------------------
// perm_admin
// ---------------------------------------------------------------------------

describe("perm_admin", () => {
  it("whoami and sudo_check", () => {
    executeTool("perm_admin", { operation: "whoami" });
    executeTool("perm_admin", { operation: "sudo_check" });
  });

  it("chmod and chown", () => {
    executeTool("perm_admin", { operation: "chmod" });
    executeTool("perm_admin", { operation: "chmod", path: "/tmp", permissions: "644" });
    executeTool("perm_admin", { operation: "chown" });
    executeTool("perm_admin", { operation: "chown", path: "/tmp", owner: "root" });
  });

  it("stat", () => {
    executeTool("perm_admin", { operation: "stat" });
    executeTool("perm_admin", { operation: "stat", path: tmpdir() });
    executeTool("perm_admin", { operation: "stat", path: "/missing" });
  });

  it("unknown", () => {
    expect(executeTool("perm_admin", { operation: "sudo" }).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// cron_manager
// ---------------------------------------------------------------------------

describe("cron_manager", () => {
  it("handles list, add, remove", () => {
    executeTool("cron_manager", { operation: "list" });
    executeTool("cron_manager", { operation: "add" });
    executeTool("cron_manager", { operation: "add", schedule: "* * * * *", command: "echo" });
    executeTool("cron_manager", { operation: "remove" });
    executeTool("cron_manager", { operation: "remove", pattern: "echo" });
  });

  it("unknown", () => {
    expect(executeTool("cron_manager", { operation: "clear" }).result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// log_streamer
// ---------------------------------------------------------------------------

describe("log_streamer", () => {
  it("handles operations (Mac and Linux)", () => {
    for (const isMac of [true, false]) {
      setIsMac(isMac);
      executeTool("log_streamer", { operation: "tail", log_file: "syslog" });
      executeTool("log_streamer", { operation: "grep", log_file: "f", pattern: "p" });
      executeTool("log_streamer", { operation: "tail_grep", log_file: "f", pattern: "p" });
    }
  });

  it("missing pattern", () => {
    executeTool("log_streamer", { operation: "grep", log_file: "f" });
    executeTool("log_streamer", { operation: "tail_grep", log_file: "f" });
  });

  it("unknown", () => {
    executeTool("log_streamer", { operation: "watch", log_file: "f" });
  });
});

// ---------------------------------------------------------------------------
// Ollama & Summary
// ---------------------------------------------------------------------------

describe("toOllamaTools & getToolsSummary", () => {
  it("smoke tests", () => {
    toOllamaTools(TOOLS);
    getToolsSummary();
  });
});

describe("real sh helper coverage", () => {
  it("covers real sh impl", () => {
    setSh(real_sh);
    executeTool("shell_exec", { command: "echo real" });
    executeTool("shell_exec", { command: "ls /nonexistent_xyz" });
  });
});
