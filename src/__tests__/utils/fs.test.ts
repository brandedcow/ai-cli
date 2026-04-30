import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as fs from "fs";
import { join } from "path";
import { tmpdir } from "os";

const { mockFsState } = vi.hoisted(() => ({
  mockFsState: { shouldFail: false }
}));

vi.mock("fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("fs")>();
  return {
    ...actual,
    renameSync: (src: string, dest: string) => {
      if (mockFsState.shouldFail) throw new Error("rename failed");
      return actual.renameSync(src, dest);
    }
  };
});

// Import writeAtomicSync AFTER the mock
import { writeAtomicSync } from "../../utils/fs.js";

describe("utils/fs - writeAtomicSync", () => {
  const testDir = join(tmpdir(), `ai-cli-fs-test-${Math.random().toString(36).slice(2)}`);

  beforeEach(() => {
    mockFsState.shouldFail = false;
    if (!fs.existsSync(testDir)) {
      // We need to use the actual fs here or ensure mkdirSync isn't broken
      // Since we only mocked renameSync, others should be fine
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  afterEach(() => {
    mockFsState.shouldFail = false;
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it("writes content to a file", () => {
    const filepath = join(testDir, "test.txt");
    const content = "hello atomic";
    writeAtomicSync(filepath, content);
    expect(fs.readFileSync(filepath, "utf-8")).toBe(content);
  });

  it("overwrites existing file", () => {
    const filepath = join(testDir, "overwrite.txt");
    fs.writeFileSync(filepath, "old content");
    const newContent = "new content";
    writeAtomicSync(filepath, newContent);
    expect(fs.readFileSync(filepath, "utf-8")).toBe(newContent);
  });

  it("cleans up .tmp file on error", () => {
    const filepath = join(testDir, "error.txt");
    const tmpPath = `${filepath}.tmp`;
    
    mockFsState.shouldFail = true;

    expect(() => writeAtomicSync(filepath, "content")).toThrow("rename failed");
    // The .tmp file should have been created by writeFileSync but then cleaned up by unlinkSync
    expect(fs.existsSync(tmpPath)).toBe(false);
  });
});
