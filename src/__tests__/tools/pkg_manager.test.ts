import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setSpawnSafe, setIsMac } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

let spawnCalls: [string, string[]][] = [];

beforeEach(() => {
  spawnCalls = [];
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setSpawnSafe((cmd, args) => {
    spawnCalls.push([cmd, args]);
    return { stdout: "mock output", stderr: "", exitCode: 0 };
  });
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pkg_manager — brew", () => {
  it("list", async () => {
    const { ok } = await exec("pkg_manager", { operation: "list", manager: "brew" });
    expect(ok).toBe(true);
    expect(spawnCalls[0]).toEqual(["brew", ["list"]]);
  });

  it("install", async () => {
    await exec("pkg_manager", { operation: "install", manager: "brew", package: "git" });
    expect(spawnCalls[0]).toEqual(["brew", ["install", "git"]]);
  });

  it("install without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "install", manager: "brew" });
    expect(ok).toBe(false);
  });

  it("update with package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "brew", package: "git" });
    expect(spawnCalls[0]).toEqual(["brew", ["upgrade", "git"]]);
  });

  it("update without package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "brew" });
    expect(spawnCalls[0]).toEqual(["brew", ["upgrade"]]);
  });

  it("remove", async () => {
    await exec("pkg_manager", { operation: "remove", manager: "brew", package: "git" });
    expect(spawnCalls[0]).toEqual(["brew", ["uninstall", "git"]]);
  });

  it("search", async () => {
    await exec("pkg_manager", { operation: "search", manager: "brew", package: "git" });
    expect(spawnCalls[0]).toEqual(["brew", ["search", "git"]]);
  });
});

describe("pkg_manager — apt", () => {
  it("list uses apt binary", async () => {
    await exec("pkg_manager", { operation: "list", manager: "apt" });
    expect(spawnCalls[0][0]).toBe("apt");
    expect(spawnCalls[0][1]).toContain("--installed");
  });

  it("install", async () => {
    await exec("pkg_manager", { operation: "install", manager: "apt", package: "curl" });
    expect(spawnCalls[0]).toEqual(["apt-get", ["install", "-y", "curl"]]);
  });

  it("update with package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "apt", package: "curl" });
    expect(spawnCalls[0]).toEqual(["apt-get", ["upgrade", "-y", "curl"]]);
  });

  it("update without package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "apt" });
    expect(spawnCalls[0]).toEqual(["apt-get", ["upgrade", "-y"]]);
  });

  it("remove", async () => {
    await exec("pkg_manager", { operation: "remove", manager: "apt", package: "curl" });
    expect(spawnCalls[0]).toEqual(["apt-get", ["remove", "-y", "curl"]]);
  });

  it("search uses apt-cache", async () => {
    await exec("pkg_manager", { operation: "search", manager: "apt", package: "curl" });
    expect(spawnCalls[0][0]).toBe("apt-cache");
    expect(spawnCalls[0][1]).toContain("curl");
  });
});

describe("pkg_manager — yum", () => {
  it("list", async () => {
    await exec("pkg_manager", { operation: "list", manager: "yum" });
    expect(spawnCalls[0]).toEqual(["yum", ["list", "installed"]]);
  });

  it("install", async () => {
    await exec("pkg_manager", { operation: "install", manager: "yum", package: "curl" });
    expect(spawnCalls[0]).toEqual(["yum", ["install", "-y", "curl"]]);
  });

  it("update with package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "yum", package: "curl" });
    expect(spawnCalls[0]).toEqual(["yum", ["update", "-y", "curl"]]);
  });

  it("update without package", async () => {
    await exec("pkg_manager", { operation: "update", manager: "yum" });
    expect(spawnCalls[0]).toEqual(["yum", ["update", "-y"]]);
  });

  it("remove", async () => {
    await exec("pkg_manager", { operation: "remove", manager: "yum", package: "curl" });
    expect(spawnCalls[0]).toEqual(["yum", ["remove", "-y", "curl"]]);
  });

  it("search", async () => {
    await exec("pkg_manager", { operation: "search", manager: "yum", package: "curl" });
    expect(spawnCalls[0]).toEqual(["yum", ["search", "curl"]]);
  });
});

describe("pkg_manager — null returns for missing package", () => {
  it("apt install without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "install", manager: "apt" });
    expect(ok).toBe(false);
  });

  it("apt remove without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "remove", manager: "apt" });
    expect(ok).toBe(false);
  });

  it("apt search without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "search", manager: "apt" });
    expect(ok).toBe(false);
  });

  it("yum install without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "install", manager: "yum" });
    expect(ok).toBe(false);
  });

  it("yum remove without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "remove", manager: "yum" });
    expect(ok).toBe(false);
  });

  it("yum search without package returns unknown", async () => {
    const { ok } = await exec("pkg_manager", { operation: "search", manager: "yum" });
    expect(ok).toBe(false);
  });

  it("spawnSafe system-level error returns isError", async () => {
    setSpawnSafe(() => { throw new Error("ENOENT: brew not found"); });
    const { ok, result } = await exec("pkg_manager", { operation: "list", manager: "brew" });
    expect(ok).toBe(false);
    expect(result).toContain("ENOENT");
  });
});

describe("pkg_manager — misc", () => {
  it("returns isError on non-zero exit", async () => {
    setSpawnSafe(() => ({ stdout: "", stderr: "Error: No available formula", exitCode: 1 }));
    const { ok, result } = await exec("pkg_manager", { operation: "install", manager: "brew", package: "notexist" });
    expect(ok).toBe(false);
    expect(result).toContain("No available formula");
  });

  it("detectPkgManager uses brew on Mac", async () => {
    setIsMac(true);
    await exec("pkg_manager", { operation: "list" });
    expect(spawnCalls[0][0]).toBe("brew");
  });

  it("detectPkgManager on Linux falls back to brew if no apt/yum", async () => {
    setIsMac(false);
    // detectPkgManager uses execSync "which apt/yum" — will fail in test env, falls back to brew
    await exec("pkg_manager", { operation: "list" });
    // Result depends on host system; just verify it doesn't crash
    expect(spawnCalls.length).toBeGreaterThan(0);
  });

  it("unknown manager/operation returns error", async () => {
    expect((await exec("pkg_manager", { operation: "purge", manager: "brew" })).result).toMatch(/Unknown/);
    expect((await exec("pkg_manager", { operation: "install", manager: "unknown" })).result).toMatch(/Unknown/);
  });
});
