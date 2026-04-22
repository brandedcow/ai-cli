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
  PERSONAS_DIR,
  PERSONAS_HISTORY_DIR
} from "../../core/persona.js";

describe("Persona Persistence (Atomic Writes)", () => {
  beforeEach(() => {
    if (!fs.existsSync(mockHome)) {
      fs.mkdirSync(mockHome, { recursive: true });
    }
    // initAiCliDir should work fine here
    initAiCliDir();
  });

  afterEach(() => {
    if (fs.existsSync(mockHome)) {
      fs.rmSync(mockHome, { recursive: true, force: true });
    }
    fs.mkdirSync(mockHome, { recursive: true });
  });

  it("creates a persona atomically", () => {
    const name = "test-persona";
    const filepath = createPersona(name);
    expect(fs.existsSync(filepath)).toBe(true);
    const content = fs.readFileSync(filepath, "utf-8");
    expect(content).toContain(`name: ${name}`);
    expect(content).toContain("version: 1");
  });

  it("updates a persona atomically and maintains history", () => {
    const name = "updater";
    createPersona(name);
    const filepath = join(PERSONAS_DIR, `${name}.yml`);
    
    const newContent = `name: ${name}\nprompt: | \n  New prompt content.`;
    updatePersona(name, newContent);

    // Verify current version
    const updated = fs.readFileSync(filepath, "utf-8");
    expect(updated).toContain("version: 2");
    expect(updated).toContain("New prompt content.");

    // Verify history
    const history = listPersonaHistory(name);
    expect(history.length).toBe(1);
    expect(history[0].version).toBe(1);
    expect(fs.existsSync(history[0].path)).toBe(true);
    const oldContent = fs.readFileSync(history[0].path, "utf-8");
    expect(oldContent).toContain("version: 1");
    expect(oldContent).toContain("You are a helpful assistant.");
  });

  it("increments version multiple times", () => {
    const name = "multi-step";
    createPersona(name);
    
    updatePersona(name, `name: ${name}\nprompt: step 2`);
    updatePersona(name, `name: ${name}\nprompt: step 3`);

    const filepath = join(PERSONAS_DIR, `${name}.yml`);
    const content = fs.readFileSync(filepath, "utf-8");
    expect(content).toContain("version: 3");

    const history = listPersonaHistory(name);
    expect(history.length).toBe(2);
    expect(history[0].version).toBe(1);
    expect(history[1].version).toBe(2);
  });

  it("loadPersona works after update", () => {
    const name = "loader";
    createPersona(name);
    updatePersona(name, `name: ${name}\nprompt: updated prompt`);

    const persona = loadPersona(name);
    expect(persona.name).toBe(name);
    expect(persona.prompt).toBe("updated prompt");
  });
});
