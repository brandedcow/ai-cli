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
