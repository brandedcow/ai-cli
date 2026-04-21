import { readFileSync, unlinkSync, mkdirSync, existsSync, readdirSync, renameSync } from "fs";
import { join, basename } from "path";
import { parse } from "yaml";
import { AI_CLI_DIR } from "./persona.js";
import { writeAtomicSync } from "../utils/fs.js";

export const SKILLS_DIR = join(AI_CLI_DIR, "skills");

export interface Skill {
  name: string;
  description?: string;
  prompt: string;
}

/** Ensure ~/.ai-cli/skills exists. Call once at startup. */
export function initSkillsDir(): void {
  try {
    mkdirSync(SKILLS_DIR, { recursive: true });
  } catch (err) {
    throw new Error(`Cannot create skills directory at ${SKILLS_DIR}. Please check folder permissions.`);
  }
}

/**
 * Parse a skill markdown file with optional YAML frontmatter.
 * Format:
 *   ---
 *   name: review
 *   description: "..."
 *   ---
 *
 *   Prompt body here...
 */
export function parseSkillFile(raw: string, filepath: string): Skill {
  if (!raw.startsWith("---")) {
    // No frontmatter — treat entire content as prompt, derive name from filename
    const name = basename(filepath, ".md");
    const prompt = raw.trim();
    if (!prompt) throw new Error(`Skill file is empty: ${filepath}`);
    return { name, prompt };
  }

  const endIdx = raw.indexOf("\n---", 3);
  if (endIdx === -1) {
    throw new Error(`Invalid skill file: unclosed frontmatter in ${filepath}`);
  }

  const frontmatterRaw = raw.slice(3, endIdx).trim();
  const body = raw.slice(endIdx + 4).trim();

  let parsed: unknown;
  try {
    parsed = parse(frontmatterRaw);
  } catch {
    throw new Error(`Failed to parse skill frontmatter: ${filepath}`);
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid skill frontmatter: ${filepath}`);
  }

  const p = parsed as Record<string, unknown>;
  if (typeof p.name !== "string") {
    throw new Error(`Skill frontmatter must have a string "name" field: ${filepath}`);
  }

  if (!body) {
    throw new Error(`Skill file has no prompt body: ${filepath}`);
  }

  return {
    name: p.name,
    ...(typeof p.description === "string" ? { description: p.description } : {}),
    prompt: body,
  };
}

/** Return the canonical file path for a skill name. */
export function getSkillFilePath(name: string): string {
  return join(SKILLS_DIR, `${name}.md`);
}

/** Load a skill by name from ~/.ai-cli/skills/<name>.md */
export function loadSkill(name: string): Skill {
  const filepath = getSkillFilePath(name);
  if (!existsSync(filepath)) {
    throw new Error(
      `Skill not found: "${name}". Place a .md file in ${SKILLS_DIR} or create one with /skill add <name>.`
    );
  }
  const raw = readFileSync(filepath, "utf-8");
  return parseSkillFile(raw, filepath);
}

/** List all skill names from ~/.ai-cli/skills/ */
export function listSkills(): string[] {
  if (!existsSync(SKILLS_DIR)) return [];
  return readdirSync(SKILLS_DIR)
    .filter((f) => f.endsWith(".md") && !f.endsWith(".tmp"))
    .map((f) => f.slice(0, -3))
    .sort();
}

/**
 * Write a skill markdown file atomically.
 * Overwrites if it already exists.
 */
export function saveSkill(name: string, content: string): void {
  mkdirSync(SKILLS_DIR, { recursive: true });
  const filepath = getSkillFilePath(name);
  writeAtomicSync(filepath, content);
}

/** Read the raw markdown content of a skill file. */
export function readSkillRaw(name: string): string {
  const filepath = getSkillFilePath(name);
  if (!existsSync(filepath)) {
    throw new Error(`Skill not found: "${name}".`);
  }
  return readFileSync(filepath, "utf-8");
}

/**
 * Delete a skill from ~/.ai-cli/skills/<name>.md.
 * Throws if the skill does not exist.
 */
export function removeSkill(name: string): void {
  const filepath = getSkillFilePath(name);
  if (!existsSync(filepath)) {
    throw new Error(`Skill "${name}" not found.`);
  }
  unlinkSync(filepath);
}

/**
 * Return a starter skill markdown template for the given name.
 * Used as fallback when LLM generation is unavailable.
 */
export function generateSkillStarter(name: string): string {
  return `---
name: ${name}
description: >
  ${name} skill.
---

You are an expert assistant. When the user provides content, apply your ${name} expertise to give specific, actionable feedback.
`;
}
