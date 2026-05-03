import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac } from "../../tools/index.js";
import { mkdtempSync, writeFileSync, mkdirSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

function tmpDir() {
  const dir = mkdtempSync(join(tmpdir(), "ai-cli-test-"));
  return dir;
}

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

describe("write_file + read_file", () => {
  it("write then read roundtrip", async () => {
    const dir = tmpDir();
    const path = join(dir, "test.txt");
    const content = "hello from test";

    const writeOut = await exec("write_file", { path, content });
    expect(writeOut.ok).toBe(true);
    expect(writeOut.result).toContain("bytes");

    const readOut = await exec("read_file", { path });
    expect(readOut.ok).toBe(true);
    expect(readOut.result).toBe(content);
  });

  it("write empty content", async () => {
    const dir = tmpDir();
    const path = join(dir, "empty.txt");
    await exec("write_file", { path, content: "" });
    const { result } = await exec("read_file", { path });
    expect(result).toBe("");
  });

  it("read denied outside allowed directories", async () => {
    const { ok, result } = await exec("read_file", { path: "/etc/passwd" });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });

  it("write denied outside allowed directories", async () => {
    const { ok, result } = await exec("write_file", { path: "/etc/evil.txt", content: "x" });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });
});

describe("list_directory", () => {
  it("returns directory entries and handles empty", async () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "a.txt"), "a");
    mkdirSync(join(dir, "subdir"));

    const { ok, result } = await exec("list_directory", { path: dir });
    expect(ok).toBe(true);
    expect(result).toContain("- a.txt");
    expect(result).toContain("d subdir");

    const emptyDir = tmpDir();
    const { result: emptyRes } = await exec("list_directory", { path: emptyDir });
    expect(emptyRes).toBe("(empty)");
  });

  it("denied outside allowed directories", async () => {
    const { ok, result } = await exec("list_directory", { path: "/etc" });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });
});

describe("replace", () => {
  it("replaces unique string in file", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "hello world");
    const { ok, result } = await exec("replace", {
      path,
      old_string: "world",
      new_string: "test",
    });
    expect(ok).toBe(true);
    expect(result).toContain("Patched");
    const { result: read } = await exec("read_file", { path });
    expect(read).toBe("hello test");
  });

  it("fails if old_string not found", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "hello world");
    const { ok, result } = await exec("replace", {
      path,
      old_string: "missing",
      new_string: "x",
    });
    expect(ok).toBe(false);
    expect(result).toContain("not found");
  });

  it("fails if old_string not unique", async () => {
    const dir = tmpDir();
    const path = join(dir, "patch.txt");
    writeFileSync(path, "a a a");
    const { ok, result } = await exec("replace", {
      path,
      old_string: "a",
      new_string: "b",
    });
    expect(ok).toBe(false);
    expect(result).toContain("not unique");
  });

  it("denied outside allowed directories", async () => {
    const { ok, result } = await exec("replace", {
      path: "/etc/hosts",
      old_string: "a",
      new_string: "b",
    });
    expect(ok).toBe(false);
    expect(result).toContain("Permission denied");
  });
});
