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
