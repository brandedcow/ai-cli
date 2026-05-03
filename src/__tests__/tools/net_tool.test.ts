import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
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

  it("unknown operation", async () => {
    expect((await exec("net_tool", { operation: "ping" })).result).toContain("Unknown operation");
  });
});
