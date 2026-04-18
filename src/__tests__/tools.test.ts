import { describe, it, expect } from "vitest";
import { executeTool, toOllamaTools, getToolsSummary, TOOLS } from "../tools.js";
import { mkdtempSync, writeFileSync, existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function tmpDir() {
  return mkdtempSync(join(tmpdir(), "ai-cli-test-"));
}

// ---------------------------------------------------------------------------
// Dispatcher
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
});

// ---------------------------------------------------------------------------
// shell_exec
// ---------------------------------------------------------------------------

describe("shell_exec", () => {
  it("runs command and returns output", () => {
    const { ok, result } = executeTool("shell_exec", { command: "echo hello" });
    expect(ok).toBe(true);
    expect(result).toContain("hello");
  });

  it("returns stderr on failure", () => {
    const { ok, result } = executeTool("shell_exec", { command: "ls /nonexistent_path_xyz" });
    expect(ok).toBe(true); // handler caught it internally
    expect(result.length).toBeGreaterThan(0);
  });

  it("respects custom timeout_ms", () => {
    const { ok } = executeTool("shell_exec", { command: "echo ok", timeout_ms: 5000 });
    expect(ok).toBe(true);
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

  it("list returns directory entries", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "a.txt"), "a");
    writeFileSync(join(dir, "b.txt"), "b");

    const { ok, result } = executeTool("file_manager", { operation: "list", path: dir });
    expect(ok).toBe(true);
    expect(result).toContain("a.txt");
    expect(result).toContain("b.txt");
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
    expect(ok).toBe(true); // handler returns string, no throw
    expect(result).toContain("Unknown operation");
  });

  it("read missing file: ok:false with error text", () => {
    const { ok, result } = executeTool("file_manager", {
      operation: "read",
      path: "/nonexistent/path/xyz.txt",
    });
    expect(ok).toBe(false);
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// proc_monitor
// ---------------------------------------------------------------------------

describe("proc_monitor", () => {
  it("list returns process list", () => {
    const { ok, result } = executeTool("proc_monitor", { operation: "list" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("inspect by name returns output", () => {
    const { ok, result } = executeTool("proc_monitor", { operation: "inspect", name: "node" });
    expect(ok).toBe(true);
    expect(typeof result).toBe("string");
  });

  it("kill without pid returns error message", () => {
    const { ok, result } = executeTool("proc_monitor", { operation: "kill" });
    expect(ok).toBe(true);
    expect(result).toBe("pid required to kill");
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
  it("cpu metric returns non-empty string", () => {
    const { ok, result } = executeTool("sys_telemetry", { metric: "cpu" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("ram metric returns non-empty string", () => {
    const { ok, result } = executeTool("sys_telemetry", { metric: "ram" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("disk metric returns non-empty string", () => {
    const { ok, result } = executeTool("sys_telemetry", { metric: "disk" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("all metric returns cpu + ram + disk sections", () => {
    const { ok, result } = executeTool("sys_telemetry", { metric: "all" });
    expect(ok).toBe(true);
    expect(result).toContain("CPU");
    expect(result).toContain("RAM");
    expect(result).toContain("DISK");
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
  it("ports returns non-empty string", () => {
    const { ok, result } = executeTool("net_tool", { operation: "ports" });
    expect(ok).toBe(true);
    expect(typeof result).toBe("string");
  });

  it("ip returns non-empty string", () => {
    const { ok, result } = executeTool("net_tool", { operation: "ip" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("curl without url returns error", () => {
    const { ok, result } = executeTool("net_tool", { operation: "curl" });
    expect(ok).toBe(true);
    expect(result).toBe("url required for curl");
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("net_tool", { operation: "ping" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// perm_admin
// ---------------------------------------------------------------------------

describe("perm_admin", () => {
  it("whoami returns user info", () => {
    const { ok, result } = executeTool("perm_admin", { operation: "whoami" });
    expect(ok).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("stat on existing path returns JSON", () => {
    const { ok, result } = executeTool("perm_admin", { operation: "stat", path: tmpdir() });
    expect(ok).toBe(true);
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("size");
    expect(parsed).toHaveProperty("mode");
  });

  it("stat on missing path returns error string", () => {
    const { result } = executeTool("perm_admin", { operation: "stat", path: "/nonexistent_xyz" });
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("chmod without path returns error", () => {
    const { result } = executeTool("perm_admin", { operation: "chmod" });
    expect(result).toContain("required");
  });

  it("chown without path returns error", () => {
    const { result } = executeTool("perm_admin", { operation: "chown" });
    expect(result).toContain("required");
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("perm_admin", { operation: "sudo" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// cron_manager
// ---------------------------------------------------------------------------

describe("cron_manager", () => {
  it("list returns string", () => {
    const { ok, result } = executeTool("cron_manager", { operation: "list" });
    expect(ok).toBe(true);
    expect(typeof result).toBe("string");
  });

  it("add without schedule returns error", () => {
    const { result } = executeTool("cron_manager", { operation: "add" });
    expect(result).toContain("required");
  });

  it("remove without pattern returns error", () => {
    const { result } = executeTool("cron_manager", { operation: "remove" });
    expect(result).toContain("required");
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("cron_manager", { operation: "clear" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// log_streamer
// ---------------------------------------------------------------------------

describe("log_streamer", () => {
  it("tail on existing log file returns string", () => {
    const dir = tmpDir();
    const logPath = join(dir, "test.log");
    writeFileSync(logPath, "line1\nline2\nline3\n");

    const { ok, result } = executeTool("log_streamer", {
      operation: "tail",
      log_file: logPath,
      lines: 2,
    });
    expect(ok).toBe(true);
    expect(result).toContain("line");
  });

  it("grep without pattern returns error", () => {
    const { result } = executeTool("log_streamer", { operation: "grep", log_file: "/tmp/x.log" });
    expect(result).toBe("pattern required for grep");
  });

  it("tail_grep without pattern returns error", () => {
    const { result } = executeTool("log_streamer", { operation: "tail_grep", log_file: "/tmp/x.log" });
    expect(result).toBe("pattern required for tail_grep");
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("log_streamer", { operation: "watch", log_file: "/tmp/x.log" });
    expect(result).toContain("Unknown operation");
  });
});

// ---------------------------------------------------------------------------
// svc_control
// ---------------------------------------------------------------------------

describe("svc_control", () => {
  it("list returns string", () => {
    const { ok, result } = executeTool("svc_control", { operation: "list" });
    expect(ok).toBe(true);
    expect(typeof result).toBe("string");
  });

  it("status without service returns 'service required'", () => {
    const { result } = executeTool("svc_control", { operation: "status" });
    expect(result).toBe("service required");
  });

  it("start without service returns 'service required'", () => {
    const { result } = executeTool("svc_control", { operation: "start" });
    expect(result).toBe("service required");
  });

  it("stop without service returns 'service required'", () => {
    const { result } = executeTool("svc_control", { operation: "stop" });
    expect(result).toBe("service required");
  });

  it("restart without service returns 'service required'", () => {
    const { result } = executeTool("svc_control", { operation: "restart" });
    expect(result).toBe("service required");
  });

  it("unknown operation returns error string", () => {
    const { result } = executeTool("svc_control", { operation: "enable" });
    expect(result).toMatch(/[Uu]nknown/);
  });
});

// ---------------------------------------------------------------------------
// pkg_manager
// ---------------------------------------------------------------------------

describe("pkg_manager", () => {
  it("list with explicit brew manager returns string", () => {
    const { ok, result } = executeTool("pkg_manager", { operation: "list", manager: "brew" });
    expect(ok).toBe(true);
    expect(typeof result).toBe("string");
  });

  it("unknown manager/operation returns error string", () => {
    const { result } = executeTool("pkg_manager", { operation: "purge", manager: "brew" });
    expect(result).toMatch(/[Uu]nknown/);
  });

  it("unknown manager returns error string", () => {
    const { result } = executeTool("pkg_manager", { operation: "install", manager: "pip" });
    expect(result).toMatch(/[Uu]nknown/);
  });
});

// ---------------------------------------------------------------------------
// toOllamaTools
// ---------------------------------------------------------------------------

describe("toOllamaTools", () => {
  it("returns array of same length as input", () => {
    expect(toOllamaTools(TOOLS)).toHaveLength(TOOLS.length);
  });

  it("handles empty array", () => {
    expect(toOllamaTools([])).toHaveLength(0);
  });

  it("each element has type 'function'", () => {
    for (const t of toOllamaTools(TOOLS)) {
      expect(t.type).toBe("function");
    }
  });

  it("function.name matches source tool name", () => {
    const converted = toOllamaTools(TOOLS);
    for (let i = 0; i < TOOLS.length; i++) {
      expect(converted[i].function.name).toBe(TOOLS[i].name);
    }
  });

  it("function.parameters deep-equals input_schema", () => {
    const converted = toOllamaTools(TOOLS);
    for (let i = 0; i < TOOLS.length; i++) {
      expect(converted[i].function.parameters).toEqual(TOOLS[i].input_schema);
    }
  });

  it("function.description is a string", () => {
    for (const t of toOllamaTools(TOOLS)) {
      expect(typeof t.function.description).toBe("string");
    }
  });
});

// ---------------------------------------------------------------------------
// getToolsSummary
// ---------------------------------------------------------------------------

describe("getToolsSummary", () => {
  it("returns non-empty string", () => {
    const s = getToolsSummary();
    expect(typeof s).toBe("string");
    expect(s.length).toBeGreaterThan(0);
  });

  it("contains AVAILABLE TOOLS header", () => {
    expect(getToolsSummary()).toContain("AVAILABLE TOOLS");
  });

  it("contains each tool name", () => {
    const s = getToolsSummary();
    for (const t of TOOLS) {
      expect(s).toContain(t.name);
    }
  });

  it("each tool entry uses bold markdown formatting", () => {
    const s = getToolsSummary();
    for (const t of TOOLS) {
      expect(s).toContain(`**${t.name}**`);
    }
  });
});
