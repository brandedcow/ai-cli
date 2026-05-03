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
