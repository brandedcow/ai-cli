import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: any) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe(() => ({ stdout: "MOCK SPAWN", stderr: "", exitCode: 0 }));
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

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

  it("curl requires url", async () => {
    const { ok, result } = await exec("net_tool", { operation: "curl" });
    expect(ok).toBe(false);
    expect(result).toBe("url required for curl");
  });

  it("curl uses spawnSafe with url and extra args", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => {
      calls.push([cmd, args]);
      return { stdout: "HTTP/1.1 200 OK", stderr: "", exitCode: 0 };
    });
    const { ok, result } = await exec("net_tool", { operation: "curl", url: "https://example.com", curl_args: "-v" });
    expect(ok).toBe(true);
    expect(result).toBe("HTTP/1.1 200 OK");
    expect(calls[0][0]).toBe("curl");
    expect(calls[0][1]).toContain("https://example.com");
    expect(calls[0][1]).toContain("-v");
    // URL must come after "--" separator
    const dashDashIdx = calls[0][1].indexOf("--");
    const urlIdx = calls[0][1].indexOf("https://example.com");
    expect(dashDashIdx).toBeGreaterThan(-1);
    expect(urlIdx).toBeGreaterThan(dashDashIdx);
  });

  it("curl returns isError on non-zero exit", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "curl: (6) Could not resolve host", exitCode: 6 }));
    const { ok, result } = await exec("net_tool", { operation: "curl", url: "https://bad.host" });
    expect(ok).toBe(false);
    expect(result).toContain("Could not resolve host");
  });

  it("unknown operation", async () => {
    expect((await exec("net_tool", { operation: "ping" })).result).toContain("Unknown operation");
  });
});
