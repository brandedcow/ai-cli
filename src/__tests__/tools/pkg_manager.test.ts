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

describe("pkg_manager", () => {
  it("handles brew/apt/yum", async () => {
    await exec("pkg_manager", { operation: "list", manager: "brew" });
    await exec("pkg_manager", { operation: "list", manager: "apt" });
    await exec("pkg_manager", { operation: "list", manager: "yum" });
    await exec("pkg_manager", { operation: "install", manager: "brew", package: "git" });
  });

  it("detectPkgManager (Mac and Linux)", async () => {
    setIsMac(true);
    await exec("pkg_manager", { operation: "list" });
    
    setIsMac(false);
    await exec("pkg_manager", { operation: "list" });
  });

  it("unknown", async () => {
    expect((await exec("pkg_manager", { operation: "purge", manager: "brew" })).result).toMatch(/[Uu]nknown/);
    expect((await exec("pkg_manager", { operation: "install", manager: "unknown" })).result).toMatch(/Unknown/);
  });
});
