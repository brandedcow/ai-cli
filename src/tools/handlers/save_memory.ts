import { mkdirSync } from "fs";
import { join } from "path";
import { writeAtomicSync } from "../../utils/fs.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const saveMemoryTool: ToolProvider = {
  definition: {
    name: "save_memory",
    description: "Save a named memory entry to the project's memory store. Memories are injected into the system prompt at the start of each session.",
    input_schema: {
      type: "object",
      properties: {
        key: { type: "string", description: "Unique name for this memory entry (e.g. 'project_overview', 'auth_notes')" },
        content: { type: "string", description: "Content to save" },
      },
      required: ["key", "content"],
    },
  },
  label(input: ToolInput): string {
    return `save memory: ${input.key}`;
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const key = (input.key as string).replace(/[^a-zA-Z0-9_-]/g, "_");
    const content = input.content as string;
    const memoryDir = join(context.cwd, ".ai-cli", "memory");

    try {
      mkdirSync(memoryDir, { recursive: true });
      const filePath = join(memoryDir, `${key}.md`);
      writeAtomicSync(filePath, content);
      return { content: `Memory "${key}" saved to ${filePath}` };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
