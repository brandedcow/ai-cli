import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { join } from "path";
import * as fs from "fs";

// Use vi.hoisted for the mock folder path
const { mockHome } = vi.hoisted(() => {
  const tempBase = "/tmp";
  const mockPath = `${tempBase}/ai-cli-test-${Math.random().toString(36).slice(2)}`;
  return { mockHome: mockPath };
});

vi.mock("os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("os")>();
  return {
    ...actual,
    homedir: () => mockHome,
  };
});

// Now import persona functions
import { 
  initAiCliDir, 
  createPersona, 
  updatePersona, 
  loadPersona, 
  listPersonaHistory,
  PERSONAS_DIR
} from "../../core/persona.js";

describe("Persona Persistence", () => {
  beforeEach(() => {
    if (!fs.existsSync(mockHome)) {
      fs.mkdirSync(mockHome, { recursive: true });
    }
    initAiCliDir();
  });

  afterEach(() => {
    if (fs.existsSync(mockHome)) {
      fs.rmSync(mockHome, { recursive: true, force: true });
    }
    fs.mkdirSync(mockHome, { recursive: true });
  });

  it("creates a persona atomically as .md", () => {
    const name = "test-persona";
    const filepath = createPersona(name);
    expect(filepath.endsWith(".md")).toBe(true);
    expect(fs.existsSync(filepath)).toBe(true);
    const content = fs.readFileSync(filepath, "utf-8");
    expect(content).toContain(`name: ${name}`);
    expect(content).toContain("You are a helpful assistant.");
    expect(content).toContain("---");
  });

  it("updates a persona atomically without history", () => {
    const name = "updater";
    createPersona(name);
    const filepath = join(PERSONAS_DIR, `${name}.md`);
    
    const newContent = `---\nname: ${name}\ndescription: "updated"\n---\n\nNew prompt content.`;
    updatePersona(name, newContent);

    // Verify current version
    const updated = fs.readFileSync(filepath, "utf-8");
    expect(updated).toContain("description: updated");
    expect(updated).toContain("New prompt content.");

    // Verify history is empty
    const history = listPersonaHistory(name);
    expect(history.length).toBe(0);
  });

  it("migrates legacy .yml personas", () => {
    const name = "legacy";
    const ymlPath = join(PERSONAS_DIR, `${name}.yml`);
    const ymlContent = `name: ${name}\ndescription: "old"\nprompt: "old prompt"`;
    fs.writeFileSync(ymlPath, ymlContent);

    // Re-init to trigger migration
    initAiCliDir();

    expect(fs.existsSync(ymlPath)).toBe(false);
    const mdPath = join(PERSONAS_DIR, `${name}.md`);
    expect(fs.existsSync(mdPath)).toBe(true);
    
    const persona = loadPersona(name);
    expect(persona.name).toBe(name);
    expect(persona.description).toBe("old");
    expect(persona.prompt).toBe("old prompt");
  });

  it("loadPersona works after update", () => {
    const name = "loader";
    createPersona(name);
    const newContent = `---\nname: ${name}\n---\n\nupdated prompt`;
    updatePersona(name, newContent);

    const persona = loadPersona(name);
    expect(persona.name).toBe(name);
    expect(persona.prompt).toBe("updated prompt");
  });
});
