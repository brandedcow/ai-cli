import { loadSkill } from "../../core/skills.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const activateSkillTool: ToolProvider = {
  definition: {
    name: "activate_skill",
    description: "Load a skill by name and return its instructions. Use this to apply a skill's guidance to the current task.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Name of the skill to activate" },
      },
      required: ["name"],
    },
  },
  label(input: ToolInput): string {
    return `activate skill: ${input.name}`;
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const name = input.name as string;
    try {
      const skill = loadSkill(name);
      return { content: `Skill "${name}" activated.\n\n${skill.prompt}` };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
