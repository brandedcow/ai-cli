import { sh } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const shellExecTool: ToolProvider = {
  definition: {
    name: "shell_exec",
    description: "Execute any shell command. Primary interface for all system operations. Returns stdout and stderr.",
    input_schema: {
      type: "object",
      properties: {
        command: { type: "string", description: "The shell command to execute" },
        timeout_ms: { type: "number", description: "Optional timeout in milliseconds (default 15000)" },
      },
      required: ["command"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const cmd = input.command as string;
    const timeout = typeof input.timeout_ms === "number" ? input.timeout_ms : 15000;
    try {
      const result = sh(cmd, timeout);
      return { content: result };
    } catch (err) {
      return { 
        content: err instanceof Error ? err.message : String(err),
        isError: true 
      };
    }
  },
};
