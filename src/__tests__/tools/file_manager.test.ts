import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";
import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

function tmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "ai-cli-test-"));
  return dir;
}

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

describe("file_manager", () => {
  it("write then read roundtrip", async () => {
    const dir = tmpDir();
    const path = join(dir, "test.txt");
    const content = "hello from test";

    const writeOut = await exec("file_manager", { operation: "write", path, content });
    expect(writeOut.ok).toBe(true);
    expect(writeOut.result).toContain("bytes");

    const readOut = await exec("file_manager", { operation: "read", path });
    expect(readOut.ok).toBe(true);
    expect(readOut.result).toBe(content);
  });

  it("write empty content if not provided", async () => {
    const dir = tmpDir();
    const path = join(dir, "empty.txt");
    await exec("file_manager", { operation: "write", path });
    const { result } = await exec("file_manager", { operation: "read", path });
    expect(result).toBe("");
  });

  it("list returns directory entries and handles empty", async () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "a.txt"), "a");
    mkdirSync(join(dir, "subdir"));

    const { ok, result } = await exec("file_manager", { operation: "list", path: dir });
    expect(ok).toBe(true);
    expect(result).toContain("- a.txt");
    expect(result).toContain("d subdir");

    const emptyDir = tmpDir();
    const { result: emptyRes } = await exec("file_manager", { operation: "list", path: emptyDir });
    expect(emptyRes).toBe("(empty)");
  });

  it("delete removes file", async () => {
    const dir = tmpDir();
    const path = join(dir, "del.txt");
    writeFileSync(path, "bye");

    const { ok } = await exec("file_manager", { operation: "delete", path });
    expect(ok).toBe(true);
    expect(existsSync(path)).toBe(false);
  });

  it("move renames file", async () => {
    const dir = tmpDir();
    const src = join(dir, "src.txt");
    const dest = join(dir, "dest.txt");
    writeFileSync(src, "data");

    const { ok, result } = await exec("file_manager", { operation: "move", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(result).toContain("→");
    expect(existsSync(dest)).toBe(true);
    expect(existsSync(src)).toBe(false);
  });

  it("copy duplicates file", async () => {
    const dir = tmpDir();
    const src = join(dir, "orig.txt");
    const dest = join(dir, "copy.txt");
    writeFileSync(src, "data");

    const { ok } = await exec("file_manager", { operation: "copy", path: src, destination: dest });
    expect(ok).toBe(true);
    expect(existsSync(src)).toBe(true);
    expect(existsSync(dest)).toBe(true);
  });

  it("unknown operation returns error string", async () => {
    const { ok, result } = await exec("file_manager", { operation: "teleport", path: "/tmp" });
    expect(ok).toBe(false);
    expect(result).toContain("Unknown operation");
  });
});
