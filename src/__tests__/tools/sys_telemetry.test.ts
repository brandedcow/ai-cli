import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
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
