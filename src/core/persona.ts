import { readFileSync, unlinkSync, mkdirSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { parse } from "yaml";
import { 
  ResourceManager, 
  Resource, 
  parseMarkdownWithFrontmatter, 
  serializeMarkdownWithFrontmatter 
} from "./resource_manager.js";

export const AI_CLI_DIR = join(homedir(), ".ai-cli");
export const PERSONAS_DIR = join(AI_CLI_DIR, "personas");

export interface Persona extends Resource {}

const personaManager = new ResourceManager<Persona>(
  PERSONAS_DIR,
  ".md",
  parseMarkdownWithFrontmatter,
  serializeMarkdownWithFrontmatter
);

/** Convert legacy .yml/.yaml personas to .md with frontmatter. */
function migrateLegacyPersonas(): void {
  if (!existsSync(PERSONAS_DIR)) return;
  const files = readdirSync(PERSONAS_DIR);
  for (const file of files) {
    if (file.endsWith(".yml") || file.endsWith(".yaml")) {
      const filepath = join(PERSONAS_DIR, file);
      try {
        const raw = readFileSync(filepath, "utf-8");
        const parsed = parse(raw);
        if (parsed && typeof parsed === "object" && (parsed as any).name && (parsed as any).prompt) {
          const persona: Persona = {
            name: (parsed as any).name,
            description: (parsed as any).description,
            prompt: (parsed as any).prompt,
          };
          personaManager.save(persona);
          unlinkSync(filepath);
        }
      } catch (err) {
        console.error(`Failed to migrate persona ${file}:`, err);
      }
    }
  }
}

/** Ensure ~/.ai-cli and subdirectories exist. Call once at startup. */
export function initAiCliDir(): void {
  try {
    mkdirSync(PERSONAS_DIR, { recursive: true });
    migrateLegacyPersonas();
  } catch (err) {
    throw new Error(`Cannot create configuration directory at ${AI_CLI_DIR}. Please check folder permissions.`);
  }
}

/**
 * Load a persona by name or explicit file path.
 */
export function loadPersona(nameOrPath: string): Persona {
  // Try manager first
  if (personaManager.exists(nameOrPath)) {
    return personaManager.load(nameOrPath);
  }

  // Explicit path
  let raw: string;
  try {
    raw = readFileSync(nameOrPath, "utf-8");
  } catch {
    throw new Error(
      `Persona not found: "${nameOrPath}". Place a .md file in ${PERSONAS_DIR} or pass a valid file path.`
    );
  }

  return parseMarkdownWithFrontmatter<Persona>(raw, nameOrPath);
}

/** List all persona names from ~/.ai-cli/personas/ */
export function listPersonas(): string[] {
  return personaManager.list();
}

/** Return the canonical file path for a persona name. */
export function getPersonaFilePath(name: string): string {
  return personaManager.getFilePath(name);
}

/**
 * Create a template persona at ~/.ai-cli/personas/<name>.md.
 * Returns the file path. Throws if the persona already exists.
 */
export function createPersona(name: string): string {
  if (personaManager.exists(name)) {
    throw new Error(`Persona "${name}" already exists at ${personaManager.getFilePath(name)}`);
  }
  const persona: Persona = {
    name,
    description: "",
    prompt: "You are a helpful assistant.",
  };
  personaManager.save(persona);
  return personaManager.getFilePath(name);
}

/**
 * Save new content. Archiving removed in favor of simple metadata.
 */
export function updatePersona(name: string, newContent: string): void {
  const filepath = personaManager.getFilePath(name);
  const persona = parseMarkdownWithFrontmatter<Persona>(newContent, filepath);
  persona.name = name; // Enforce consistency
  personaManager.save(persona);
}

/**
 * History removed. Returns empty array for compatibility.
 /**
  * History removed. Returns empty array for compatibility.
  * @deprecated Use file system metadata (mtime) for recency/versioning instead.
  */
 export function listPersonaHistory(name: string): Array<{ version: number; path: string }> {
   return [];
 }

 export const PERSONA_INTERVIEW_SYSTEM_PROMPT = `You are a persona design assistant helping a user create a custom AI assistant persona for their CLI tool.

 Conduct a short, focused interview (3–4 questions maximum) to understand what the user wants, then produce a <persona> block.

 RULES:
 - Ask ONE question at a time. Wait for the answer.
 - Cover: (1) role/purpose, (2) tone/style, (3) domain expertise or constraints. Optional 4th if needed.
 - Keep questions to one sentence each.
 - Do NOT offer options or ask for confirmation mid-interview.

 COMPLETION:
 When you have enough information, output the <persona> block wrapped exactly like this — no text after it:

 <persona>
 ---
 name: <the name provided>
 description: "<one-sentence summary>"
 ---

 <3–8 sentence system prompt injected before every user message>
 </persona>

 Start immediately with a one-sentence welcome and your first question.`;
/**
 * Extract and parse the <persona>...</persona> block from LLM output.
 * Returns null if no block is present. Throws if block is found but format is invalid.
 */
export function extractPersonaFromLLMOutput(text: string): { raw: string; persona: Persona } | null {
  const match = text.match(/<persona>([\s\S]*?)<\/persona>/);
  if (!match) return null;
  const raw = match[1].trim();
  const persona = parseMarkdownWithFrontmatter<Persona>(raw, "<LLM output>");
  return { raw, persona };
}

/**
 * Write LLM-generated persona to disk.
 */
export function saveInterviewPersona(name: string, content: string): string {
  const persona = parseMarkdownWithFrontmatter<Persona>(content, join(PERSONAS_DIR, `${name}.md`));
  personaManager.save(persona);
  return personaManager.getFilePath(name);
}

/**
 * Delete a persona from ~/.ai-cli/personas/<name>.md.
 */
export function removePersona(name: string): void {
  personaManager.remove(name);
}
