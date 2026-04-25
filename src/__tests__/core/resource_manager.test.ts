import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "path";
import * as fs from "fs";
import { 
  ResourceManager, 
  Resource, 
  parseMarkdownWithFrontmatter, 
  serializeMarkdownWithFrontmatter 
} from "../../core/resource_manager.js";

const TEST_DIR = "/tmp/resource-manager-test";

interface TestResource extends Resource {
  extra?: string;
}

describe("ResourceManager", () => {
  const manager = new ResourceManager<TestResource>(
    TEST_DIR,
    ".md",
    parseMarkdownWithFrontmatter,
    serializeMarkdownWithFrontmatter
  );

  beforeEach(() => {
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
    manager.init();
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it("saves and loads a resource", () => {
    const item: TestResource = {
      name: "test",
      description: "desc",
      prompt: "hello world",
      extra: "foo"
    };
    manager.save(item);
    
    const loaded = manager.load("test");
    expect(loaded.name).toBe("test");
    expect(loaded.description).toBe("desc");
    expect(loaded.prompt).toBe("hello world");
    expect(loaded.extra).toBe("foo");
  });

  it("lists resources", () => {
    manager.save({ name: "a", prompt: "p" });
    manager.save({ name: "b", prompt: "p" });
    
    const list = manager.list();
    expect(list).toEqual(["a", "b"]);
  });

  it("removes a resource", () => {
    manager.save({ name: "to-delete", prompt: "p" });
    expect(manager.exists("to-delete")).toBe(true);
    
    manager.remove("to-delete");
    expect(manager.exists("to-delete")).toBe(false);
  });

  it("reads raw content", () => {
    const item = { name: "raw", prompt: "content" };
    manager.save(item);
    
    const raw = manager.readRaw("raw");
    expect(raw).toContain("name: raw");
    expect(raw).toContain("content");
  });

  it("handles missing frontmatter during parse", () => {
    const raw = "just content";
    const path = join(TEST_DIR, "no-fm.md");
    const parsed = parseMarkdownWithFrontmatter<TestResource>(raw, path);
    expect(parsed.name).toBe("no-fm");
    expect(parsed.prompt).toBe("just content");
  });

  it("throws on invalid frontmatter during parse", () => {
    const raw = "---\ninvalid yaml\n---\ncontent";
    expect(() => parseMarkdownWithFrontmatter(raw, "path.md")).toThrow();
  });
});
