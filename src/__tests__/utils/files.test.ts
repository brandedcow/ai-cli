import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { scanFiles, inferLanguage } from "../../utils/files.js";

const testDir = join(tmpdir(), `ai-cli-files-test-${Math.random().toString(36).slice(2)}`);

function mkfile(rel: string, content = "x", size?: number) {
  const full = join(testDir, rel);
  fs.mkdirSync(join(testDir, rel.split("/").slice(0, -1).join("/")), { recursive: true });
  if (size !== undefined) {
    fs.writeFileSync(full, Buffer.alloc(size, "a"));
  } else {
    fs.writeFileSync(full, content);
  }
}

beforeEach(() => {
  fs.mkdirSync(testDir, { recursive: true });
});

afterEach(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe("scanFiles", () => {
  it("returns files in cwd", () => {
    mkfile("foo.ts");
    mkfile("bar.ts");
    const files = scanFiles(testDir);
    const paths = files.map((f) => f.relativePath);
    expect(paths).toContain("foo.ts");
    expect(paths).toContain("bar.ts");
  });

  it("returns correct name and relativePath", () => {
    mkfile("src/utils/helper.ts");
    const files = scanFiles(testDir);
    const entry = files.find((f) => f.name === "helper.ts");
    expect(entry).toBeDefined();
    expect(entry!.relativePath).toBe("src/utils/helper.ts");
  });

  it("excludes node_modules", () => {
    mkfile("node_modules/dep/index.js");
    const files = scanFiles(testDir);
    expect(files.map((f) => f.relativePath)).not.toContain("node_modules/dep/index.js");
  });

  it("excludes .git directory", () => {
    fs.mkdirSync(join(testDir, ".git"), { recursive: true });
    fs.writeFileSync(join(testDir, ".git", "HEAD"), "ref: refs/heads/main");
    const files = scanFiles(testDir);
    expect(files.find((f) => f.relativePath.startsWith(".git"))).toBeUndefined();
  });

  it("excludes dist directory", () => {
    mkfile("dist/index.js");
    const files = scanFiles(testDir);
    expect(files.map((f) => f.relativePath)).not.toContain("dist/index.js");
  });

  it("excludes files over 100KB", () => {
    mkfile("big.ts", "", 101 * 1024);
    const files = scanFiles(testDir);
    expect(files.find((f) => f.name === "big.ts")).toBeUndefined();
  });

  it("includes files exactly at 100KB", () => {
    mkfile("boundary.ts", "", 100 * 1024);
    const files = scanFiles(testDir);
    expect(files.find((f) => f.name === "boundary.ts")).toBeDefined();
  });

  it("excludes binary files by extension", () => {
    mkfile("image.png");
    mkfile("archive.zip");
    mkfile("binary.exe");
    const files = scanFiles(testDir);
    const names = files.map((f) => f.name);
    expect(names).not.toContain("image.png");
    expect(names).not.toContain("archive.zip");
    expect(names).not.toContain("binary.exe");
  });

  it("includes text files", () => {
    mkfile("README.md");
    mkfile("config.yaml");
    mkfile("script.sh");
    const files = scanFiles(testDir);
    const names = files.map((f) => f.name);
    expect(names).toContain("README.md");
    expect(names).toContain("config.yaml");
    expect(names).toContain("script.sh");
  });

  it("handles unreadable directories gracefully", () => {
    // Should not throw even with access issues
    expect(() => scanFiles("/nonexistent-path-xyz")).not.toThrow();
  });
});

describe("inferLanguage", () => {
  it("maps .ts to ts", () => expect(inferLanguage("foo.ts")).toBe("ts"));
  it("maps .tsx to tsx", () => expect(inferLanguage("foo.tsx")).toBe("tsx"));
  it("maps .js to js", () => expect(inferLanguage("foo.js")).toBe("js"));
  it("maps .py to python", () => expect(inferLanguage("foo.py")).toBe("python"));
  it("maps .go to go", () => expect(inferLanguage("foo.go")).toBe("go"));
  it("maps .rs to rust", () => expect(inferLanguage("foo.rs")).toBe("rust"));
  it("maps .json to json", () => expect(inferLanguage("foo.json")).toBe("json"));
  it("maps .yaml to yaml", () => expect(inferLanguage("foo.yaml")).toBe("yaml"));
  it("maps .sh to bash", () => expect(inferLanguage("foo.sh")).toBe("bash"));
  it("maps .css to css", () => expect(inferLanguage("foo.css")).toBe("css"));
  it("maps Dockerfile to dockerfile", () => expect(inferLanguage("Dockerfile")).toBe("dockerfile"));
  it("maps unknown extension to text", () => expect(inferLanguage("foo.xyz")).toBe("text"));
  it("works with nested path", () => expect(inferLanguage("src/core/chat.ts")).toBe("ts"));
});
