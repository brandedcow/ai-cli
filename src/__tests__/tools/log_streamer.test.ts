import { describe, it, vi, beforeEach, afterEach } from "vitest";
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
