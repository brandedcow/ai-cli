import { describe, it, expect, vi, beforeEach } from "vitest";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

// Mock spawnSync before importing anything that uses it
vi.mock("child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("child_process")>();
  return { ...actual, spawnSync: vi.fn() };
});

import { registry, createToolContext } from "../../tools/index.js";
import * as childProcess from "child_process";

const mockSpawn = (
  status: number | null,
  stdout = "",
  stderr = "",
  error?: Error
) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial SpawnSyncReturns shape sufficient for test
  const ret = { status, stdout, stderr, error, pid: 0, output: [], signal: null } as any;
  return vi.mocked(childProcess.spawnSync).mockReturnValue(ret);
};

const exec = async (input: Record<string, unknown>, cwd?: string) => {
  const context = { ...createToolContext(), ...(cwd ? { cwd } : {}) };
  const { content, isError } = await registry.executeTool("run_checks", context, input);
  return { ok: !isError, result: content };
};

describe("run_checks tool", () => {
  beforeEach(() => vi.resetAllMocks());

  it("passes when all commands succeed", async () => {
    mockSpawn(0, "ok");
    const { ok, result } = await exec({ commands: ["npm test"] });
    expect(ok).toBe(true);
    expect(result).toBe("[npm test] ✓ passed");
  });

  it("fails fast on first failure and returns its output", async () => {
    vi.mocked(childProcess.spawnSync)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial SpawnSyncReturns shape sufficient for test
      .mockReturnValueOnce({ status: 1, stdout: "", stderr: "error: type mismatch", error: undefined, pid: 0, output: [], signal: null } as any)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial SpawnSyncReturns shape sufficient for test
      .mockReturnValueOnce({ status: 0, stdout: "tests passed", stderr: "", error: undefined, pid: 0, output: [], signal: null } as any);

    const { ok, result } = await exec({ commands: ["npm run build", "npm test"] });
    expect(ok).toBe(false);
    expect(result).toContain("[npm run build] ✗ failed (exit 1)");
    expect(result).toContain("error: type mismatch");
    // Second command should NOT have been reached
    expect(result).not.toContain("npm test");
    expect(vi.mocked(childProcess.spawnSync)).toHaveBeenCalledTimes(1);
  });

  it("truncates output beyond 100 lines", async () => {
    const longOutput = Array.from({ length: 150 }, (_, i) => `line ${i}`).join("\n");
    mockSpawn(1, longOutput, "");

    const { ok, result } = await exec({ commands: ["npm test"] });
    expect(ok).toBe(false);
    expect(result).toContain("50 more lines truncated");
    expect(result.split("\n").filter((l) => l.startsWith("line")).length).toBe(100);
  });

  it("surfaces spawnSync error (e.g. ENOENT)", async () => {
    mockSpawn(null, "", "", new Error("spawnSync: ENOENT, no such file"));

    const { ok, result } = await exec({ commands: ["nonexistent-cmd"] });
    expect(ok).toBe(false);
    expect(result).toContain("spawnSync: ENOENT");
  });

  it("auto-detects scripts from package.json", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ai-cli-verify-test-"));
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ scripts: { build: "tsc", test: "vitest run" } })
    );
    mockSpawn(0);

    const { ok, result } = await exec({}, dir);
    expect(ok).toBe(true);
    expect(result).toContain("npm run build");
    expect(result).toContain("npm run test");
    expect(vi.mocked(childProcess.spawnSync)).toHaveBeenCalledTimes(2);
  });

  it("returns error when no commands and no package.json", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ai-cli-verify-empty-"));
    const { ok, result } = await exec({}, dir);
    expect(ok).toBe(false);
    expect(result).toContain("no commands provided");
  });

  it("reports multiple passing commands", async () => {
    vi.mocked(childProcess.spawnSync)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial SpawnSyncReturns shape sufficient for test
      .mockReturnValueOnce({ status: 0, stdout: "", stderr: "", error: undefined, pid: 0, output: [], signal: null } as any)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial SpawnSyncReturns shape sufficient for test
      .mockReturnValueOnce({ status: 0, stdout: "", stderr: "", error: undefined, pid: 0, output: [], signal: null } as any);

    const { ok, result } = await exec({ commands: ["npm run build", "npm test"] });
    expect(ok).toBe(true);
    expect(result).toContain("[npm run build] ✓ passed");
    expect(result).toContain("[npm test] ✓ passed");
  });
});
