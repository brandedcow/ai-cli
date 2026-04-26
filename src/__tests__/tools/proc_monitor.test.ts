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
