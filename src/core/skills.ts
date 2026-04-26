import { readFileSync, existsSync, readdirSync, mkdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { parseMarkdownWithFrontmatter, type Resource } from "./resource_manager.js";

export const GLOBAL_SKILLS_DIR = join(homedir(), ".ai-cli", "skills");

export interface Skill extends Resource {
  source: "global" | "local";
}

function getLocalSkillsDir(): string {
  return join(process.cwd(), ".ai-cli", "skills");
}

/** Ensure ~/.ai-cli/skills exists. Call once at startup. */
export function initSkillsDir(): void {
  try {
    mkdirSync(GLOBAL_SKILLS_DIR, { recursive: true });
  } catch {
    throw new Error(`Cannot create directory at ${GLOBAL_SKILLS_DIR}. Please check permissions.`);
  }
}

function loadSkillFromDir(name: string, dir: string, source: "global" | "local"): Skill | null {
  const skillFile = join(dir, name, "SKILL.md");
  if (!existsSync(skillFile)) return null;
  try {
    const raw = readFileSync(skillFile, "utf-8");
    const base = parseMarkdownWithFrontmatter<Resource>(raw, skillFile);
    return { ...base, name, source };
  } catch {
    return null;
  }
}

function listSkillNamesFromDir(dir: string): string[] {
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => existsSync(join(dir, entry.name, "SKILL.md")))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/** Load all skills from both global and local dirs. Local wins on conflict. */
export function listSkillsWithSource(): Skill[] {
  const localDir = getLocalSkillsDir();
  const globalNames = listSkillNamesFromDir(GLOBAL_SKILLS_DIR);
  const localNames = listSkillNamesFromDir(localDir);

  const skills = new Map<string, Skill>();

  for (const name of globalNames) {
    const skill = loadSkillFromDir(name, GLOBAL_SKILLS_DIR, "global");
    if (skill) skills.set(name, skill);
  }

  // Local wins — overrides global on conflict
  for (const name of localNames) {
    const skill = loadSkillFromDir(name, localDir, "local");
    if (skill) skills.set(name, skill);
  }

  return Array.from(skills.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Load a single skill by name. Local source wins over global. */
export function loadSkill(name: string): Skill {
  const localDir = getLocalSkillsDir();

  const local = loadSkillFromDir(name, localDir, "local");
  if (local) return local;

  const global = loadSkillFromDir(name, GLOBAL_SKILLS_DIR, "global");
  if (global) return global;

  throw new Error(
    `Skill not found: "${name}". Place a SKILL.md in ~/.ai-cli/skills/${name}/ or .ai-cli/skills/${name}/.`
  );
}
