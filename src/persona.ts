import { readFileSync, writeFileSync, unlinkSync, mkdirSync, existsSync, readdirSync, renameSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { parse } from "yaml";

export const AI_CLI_DIR = join(homedir(), ".ai-cli");
export const PERSONAS_DIR = join(AI_CLI_DIR, "personas");
export const PERSONAS_HISTORY_DIR = join(PERSONAS_DIR, ".history");

export interface Persona {
  name: string;
  description?: string;
  prompt: string;
}

/** Ensure ~/.ai-cli and subdirectories exist. Call once at startup. */
export function initAiCliDir(): void {
  mkdirSync(PERSONAS_DIR, { recursive: true });
  mkdirSync(PERSONAS_HISTORY_DIR, { recursive: true });
}

/**
 * Write content to a temporary file then rename to the target path for atomicity.
 * This prevents data loss if the process crashes during a write.
 */
function writeAtomicSync(filepath: string, content: string): void {
  const tmpPath = `${filepath}.tmp`;
  try {
    writeFileSync(tmpPath, content, "utf-8");
    renameSync(tmpPath, filepath);
  } catch (err) {
    if (existsSync(tmpPath)) {
      try { unlinkSync(tmpPath); } catch { /* ignore cleanup errors */ }
    }
    throw err;
  }
}

function parsePersonaYaml(raw: string, filepath: string): Persona {
  let parsed: unknown;
  try {
    parsed = parse(raw);
  } catch {
    throw new Error(`Failed to parse persona YAML: ${filepath}`);
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as Record<string, unknown>).name !== "string" ||
    typeof (parsed as Record<string, unknown>).prompt !== "string"
  ) {
    throw new Error(
      `Persona YAML must have string fields "name" and "prompt": ${filepath}`
    );
  }
  const p = parsed as { name: string; version?: number; description?: string; prompt: string };
  return {
    name: p.name,
    ...(p.description !== undefined ? { description: p.description } : {}),
    prompt: p.prompt,
  };
}

/** Load a persona YAML from ~/.ai-cli/personas/<name>.yml */
function loadPersonaFromDir(name: string): Persona | null {
  const candidates = [`${name}.yml`, `${name}.yaml`];
  for (const filename of candidates) {
    const filepath = join(PERSONAS_DIR, filename);
    if (!existsSync(filepath)) continue;
    const raw = readFileSync(filepath, "utf-8");
    return parsePersonaYaml(raw, filepath);
  }
  return null;
}

/**
 * Load a persona by name or explicit file path.
 * Resolution order:
 *   1. ~/.ai-cli/personas/<name>.yml
 *   2. Explicit file path
 */
export function loadPersona(nameOrPath: string): Persona {
  const fromDir = loadPersonaFromDir(nameOrPath);
  if (fromDir) return fromDir;

  // Explicit path
  let raw: string;
  try {
    raw = readFileSync(nameOrPath, "utf-8");
  } catch {
    throw new Error(
      `Persona not found: "${nameOrPath}". Place a YAML file in ${PERSONAS_DIR} or pass a valid file path.`
    );
  }

  return parsePersonaYaml(raw, nameOrPath);
}

/** List all persona names from ~/.ai-cli/personas/ */
export function listPersonas(): string[] {
  if (!existsSync(PERSONAS_DIR)) return [];
  return readdirSync(PERSONAS_DIR)
    .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))
    .map((f) => f.replace(/\.ya?ml$/, ""))
    .sort();
}

/** Return the canonical file path for a persona name. */
export function getPersonaFilePath(name: string): string {
  return join(PERSONAS_DIR, `${name}.yml`);
}

/**
 * Create a template persona YAML at ~/.ai-cli/personas/<name>.yml.
 * Returns the file path. Throws if the persona already exists.
 */
export function createPersona(name: string): string {
  const filepath = getPersonaFilePath(name);
  if (existsSync(filepath)) {
    throw new Error(`Persona "${name}" already exists at ${filepath}`);
  }
  mkdirSync(PERSONAS_DIR, { recursive: true });
  const template = `name: ${name}\nversion: 1\ndescription: ""\nprompt: |\n  You are a helpful assistant.\n`;
  writeAtomicSync(filepath, template);
  return filepath;
}

/** Read the version field from a raw YAML string, defaulting to 0 if absent or non-numeric. */
function readVersion(raw: string): number {
  const m = raw.match(/^version:\s*(\d+)/m);
  return m ? parseInt(m[1], 10) : 0;
}

/**
 * Archive the current persona to .history and write new content with version incremented.
 * Throws if the persona does not exist.
 */
export function updatePersona(name: string, newContent: string): void {
  const filepath = getPersonaFilePath(name);
  if (!existsSync(filepath)) {
    throw new Error(`Persona "${name}" not found.`);
  }
  const oldRaw = readFileSync(filepath, "utf-8");
  const currentVersion = readVersion(oldRaw);
  const archiveName = `${name}-v${currentVersion || 1}.yml`;
  mkdirSync(PERSONAS_HISTORY_DIR, { recursive: true });
  writeAtomicSync(join(PERSONAS_HISTORY_DIR, archiveName), oldRaw);

  const nextVersion = currentVersion + 1;
  // Inject or replace version field in new content
  let updated: string;
  if (/^version:\s*\d+/m.test(newContent)) {
    updated = newContent.replace(/^version:\s*\d+/m, `version: ${nextVersion}`);
  } else {
    // Insert after the name line
    updated = newContent.replace(/^(name:.*)$/m, `$1\nversion: ${nextVersion}`);
  }
  writeAtomicSync(filepath, updated);
}

/**
 * List archived versions for a persona, sorted oldest first.
 * Returns an array of { version, path } objects.
 */
export function listPersonaHistory(name: string): Array<{ version: number; path: string }> {
  if (!existsSync(PERSONAS_HISTORY_DIR)) return [];
  const prefix = `${name}-v`;
  return readdirSync(PERSONAS_HISTORY_DIR)
    .filter((f) => f.startsWith(prefix) && f.endsWith(".yml"))
    .map((f) => {
      const vStr = f.slice(prefix.length, -4);
      return { version: parseInt(vStr, 10), path: join(PERSONAS_HISTORY_DIR, f) };
    })
    .sort((a, b) => a.version - b.version);
}

export const PERSONA_INTERVIEW_SYSTEM_PROMPT = `You are a persona design assistant helping a user create a custom AI assistant persona for their CLI tool.

Conduct a short, focused interview (3–4 questions maximum) to understand what the user wants, then produce a complete persona YAML.

RULES:
- Ask ONE question at a time. Wait for the answer.
- Cover: (1) role/purpose, (2) tone/style, (3) domain expertise or constraints. Optional 4th if needed.
- Keep questions to one sentence each.
- Do NOT offer options or ask for confirmation mid-interview.

COMPLETION:
When you have enough information, output the YAML wrapped exactly like this — no text after it:

<persona>
name: <the name provided>
version: 1
description: "<one-sentence summary>"
prompt: |
  <3–8 sentence system prompt injected before every user message>
</persona>

Start immediately with a one-sentence welcome and your first question.`;

/**
 * Extract and parse the <persona>...</persona> block from LLM output.
 * Returns null if no block is present. Throws if block is found but YAML is invalid.
 */
export function extractPersonaFromLLMOutput(text: string): { raw: string; persona: Persona } | null {
  const match = text.match(/<persona>([\s\S]*?)<\/persona>/);
  if (!match) return null;
  const raw = match[1].trim();
  const persona = parsePersonaYaml(raw, "<LLM output>");
  return { raw, persona };
}

/**
 * Write LLM-generated persona YAML to disk.
 * Archives the old version if the persona already exists.
 * Returns the file path.
 */
export function saveInterviewPersona(name: string, yamlContent: string): string {
  mkdirSync(PERSONAS_DIR, { recursive: true });
  const filepath = getPersonaFilePath(name);
  if (existsSync(filepath)) {
    updatePersona(name, yamlContent);
  } else {
    writeAtomicSync(filepath, yamlContent);
  }
  return filepath;
}

/**
 * Delete a persona YAML from ~/.ai-cli/personas/<name>.yml.
 * Throws if the persona does not exist.
 */
export function removePersona(name: string): void {
  const filepath = getPersonaFilePath(name);
  if (!existsSync(filepath)) {
    // Also try .yaml extension
    const yamlPath = join(PERSONAS_DIR, `${name}.yaml`);
    if (existsSync(yamlPath)) {
      unlinkSync(yamlPath);
      return;
    }
    throw new Error(`Persona "${name}" not found.`);
  }
  unlinkSync(filepath);
}
