import { join } from "path";
import { AI_CLI_DIR } from "./persona.js";
import { 
  ResourceManager, 
  Resource, 
  parseMarkdownWithFrontmatter, 
  serializeMarkdownWithFrontmatter 
} from "./resource_manager.js";

export const SKILLS_DIR = join(AI_CLI_DIR, "skills");

export interface Skill extends Resource {}

const skillManager = new ResourceManager<Skill>(
  SKILLS_DIR,
  ".md",
  parseMarkdownWithFrontmatter,
  serializeMarkdownWithFrontmatter
);

/** Ensure ~/.ai-cli/skills exists. Call once at startup. */
export function initSkillsDir(): void {
  skillManager.init();
}

/**
 * Parse a skill markdown file with optional YAML frontmatter.
 * (Kept for export compatibility, though mostly handled by ResourceManager)
 */
export function parseSkillFile(raw: string, filepath: string): Skill {
  return parseMarkdownWithFrontmatter<Skill>(raw, filepath);
}

/** Return the canonical file path for a skill name. */
export function getSkillFilePath(name: string): string {
  return skillManager.getFilePath(name);
}

/** Load a skill by name from ~/.ai-cli/skills/<name>.md */
export function loadSkill(name: string): Skill {
  try {
    return skillManager.load(name);
  } catch (err) {
    throw new Error(
      `Skill not found: "${name}". Place a .md file in ${SKILLS_DIR} or create one with /skill add <name>.`
    );
  }
}

/** List all skill names from ~/.ai-cli/skills/ */
export function listSkills(): string[] {
  return skillManager.list();
}

/**
 * Write a skill markdown file atomically.
 * Overwrites if it already exists.
 */
export function saveSkill(name: string, content: string): void {
  let skill: Skill;
  try {
    skill = parseMarkdownWithFrontmatter<Skill>(content, join(SKILLS_DIR, `${name}.md`));
  } catch (err) {
    // If parsing fails, treat content as raw prompt and wrap it
    skill = {
      name,
      description: `${name} skill.`,
      prompt: content.trim()
    };
  }
  skill.name = name; // Enforce consistency
  skillManager.save(skill);
}

/** Read the raw markdown content of a skill file. */
export function readSkillRaw(name: string): string {
  return skillManager.readRaw(name);
}

/**
 * Delete a skill from ~/.ai-cli/skills/<name>.md.
 * Throws if the skill does not exist.
 */
export function removeSkill(name: string): void {
  skillManager.remove(name);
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
