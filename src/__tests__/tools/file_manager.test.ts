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

  it("read denied outside allowed directories", async () => {
    const { ok, result } = await exec("file_manager", { operation: "read", path: "/etc/passwd" });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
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

  it("list denied outside allowed directories", async () => {
    const { ok, result } = await exec("file_manager", { operation: "list", path: "/etc" });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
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

  it("patch replaces unique string in file", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "hello world");
    const { ok, result } = await exec("file_manager", {
      operation: "patch",
      path,
      old_string: "world",
      new_string: "test",
    });
    expect(ok).toBe(true);
    expect(result).toContain("Patched");
    const { result: read } = await exec("file_manager", { operation: "read", path });
    expect(read).toBe("hello test");
  });

  it("patch fails if old_string not found", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "hello world");
    const { ok, result } = await exec("file_manager", {
      operation: "patch",
      path,
      old_string: "missing",
      new_string: "x",
    });
    expect(ok).toBe(false);
    expect(result).toContain("not found");
  });

  it("patch fails if old_string not unique", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "a a a");
    const { ok, result } = await exec("file_manager", {
      operation: "patch",
      path,
      old_string: "a",
      new_string: "b",
    });
    expect(ok).toBe(false);
    expect(result).toContain("not unique");
  });

  it("patch requires old_string", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "content");
    const { ok } = await exec("file_manager", { operation: "patch", path, new_string: "x" });
    expect(ok).toBe(false);
  });

  it("patch requires new_string", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "content");
    const { ok } = await exec("file_manager", { operation: "patch", path, old_string: "content" });
    expect(ok).toBe(false);
  });

  it("patch denied outside allowed directories", async () => {
    const { ok, result } = await exec("file_manager", {
      operation: "patch",
      path: "/etc/hosts",
      old_string: "a",
      new_string: "b",
    });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });

  it("move denied if destination outside allowed directories", async () => {
    const dir = tmpDir();
    const src = join(dir, "src.txt");
    writeFileSync(src, "data");
    const { ok, result } = await exec("file_manager", {
      operation: "move",
      path: src,
      destination: "/etc/evil",
    });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });

  it("copy denied if destination outside allowed directories", async () => {
    const dir = tmpDir();
    const src = join(dir, "orig.txt");
    writeFileSync(src, "data");
    const { ok, result } = await exec("file_manager", {
      operation: "copy",
      path: src,
      destination: "/etc/evil",
    });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });

  it("unknown operation returns error string", async () => {
    const { ok, result } = await exec("file_manager", { operation: "teleport", path: "/tmp" });
    expect(ok).toBe(false);
    expect(result).toContain("Unknown operation");
  });
});
