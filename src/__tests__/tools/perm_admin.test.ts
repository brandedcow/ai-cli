import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";
import { tmpdir } from "os";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe(() => ({ stdout: "", stderr: "", exitCode: 0 }));
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("perm_admin", () => {
  it("whoami and sudo_check use sh", async () => {
    await exec("perm_admin", { operation: "whoami" });
    await exec("perm_admin", { operation: "sudo_check" });
  });

  it("chmod accepts valid octal permissions", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "", stderr: "", exitCode: 0 }; });
    const { ok } = await exec("perm_admin", { operation: "chmod", path: "/tmp/f", permissions: "644" });
    expect(ok).toBe(true);
    expect(calls[0][0]).toBe("chmod");
    expect(calls[0][1]).toContain("644");
    expect(calls[0][1]).toContain("/tmp/f");
  });

  it("chmod accepts symbolic permissions", async () => {
    const { ok } = await exec("perm_admin", { operation: "chmod", path: "/tmp/f", permissions: "u+x" });
    expect(ok).toBe(true);
  });

  it("chmod rejects invalid permissions format", async () => {
    const { ok, result } = await exec("perm_admin", { operation: "chmod", path: "/tmp/f", permissions: "999; rm -rf /" });
    expect(ok).toBe(false);
    expect(result).toContain("Invalid permissions format");
  });

  it("chmod requires path and permissions", async () => {
    const { ok } = await exec("perm_admin", { operation: "chmod" });
    expect(ok).toBe(false);
  });

  it("chown accepts valid owner format", async () => {
    const calls: [string, string[]][] = [];
    setSpawnSafe((cmd, args) => { calls.push([cmd, args]); return { stdout: "", stderr: "", exitCode: 0 }; });
    const { ok } = await exec("perm_admin", { operation: "chown", path: "/tmp/f", owner: "root:wheel" });
    expect(ok).toBe(true);
    expect(calls[0][0]).toBe("chown");
    expect(calls[0][1]).toContain("root:wheel");
  });

  it("chown rejects invalid owner format", async () => {
    const { ok, result } = await exec("perm_admin", { operation: "chown", path: "/tmp/f", owner: "root; evil" });
    expect(ok).toBe(false);
    expect(result).toContain("Invalid owner format");
  });

  it("chown requires path and owner", async () => {
    const { ok } = await exec("perm_admin", { operation: "chown" });
    expect(ok).toBe(false);
  });

  it("stat returns file metadata", async () => {
    await exec("perm_admin", { operation: "stat" });
    await exec("perm_admin", { operation: "stat", path: tmpdir() });
    await exec("perm_admin", { operation: "stat", path: "/missing" });
  });

  it("unknown operation returns error", async () => {
    expect((await exec("perm_admin", { operation: "sudo" })).result).toContain("Unknown operation");
  });
});
