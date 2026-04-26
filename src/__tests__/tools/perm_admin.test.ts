import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";
import { tmpdir } from "os";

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

describe("perm_admin", () => {
  it("whoami and sudo_check", async () => {
    await exec("perm_admin", { operation: "whoami" });
    await exec("perm_admin", { operation: "sudo_check" });
  });

  it("chmod and chown", async () => {
    await exec("perm_admin", { operation: "chmod" });
    await exec("perm_admin", { operation: "chmod", path: "/tmp", permissions: "644" });
    await exec("perm_admin", { operation: "chown" });
    await exec("perm_admin", { operation: "chown", path: "/tmp", owner: "root" });
  });

  it("stat", async () => {
    await exec("perm_admin", { operation: "stat" });
    await exec("perm_admin", { operation: "stat", path: tmpdir() });
    await exec("perm_admin", { operation: "stat", path: "/missing" });
  });

  it("unknown", async () => {
    expect((await exec("perm_admin", { operation: "sudo" })).result).toContain("Unknown operation");
  });
});
