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
  label(input: ToolInput): string {
    return String(input.command ?? "");
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const cmd = input.command as string;
    const rawTimeout = input.timeout_ms;
    
    if (rawTimeout !== undefined && typeof rawTimeout !== "number") {
      return { content: `Invalid timeout_ms: expected number, got ${typeof rawTimeout}`, isError: true };
    }

    const timeout = typeof rawTimeout === "number" ? rawTimeout : 15000;
    try {
      const result = sh(cmd, timeout, context.cwd);
      return { content: result };
    } catch (err) {
      // execSync attaches stderr/stdout to the error; surface them for the LLM
      const e = err as { stderr?: Buffer | string; stdout?: Buffer | string; message?: string };
      const stderr = typeof e.stderr === "string" ? e.stderr.trim() : e.stderr?.toString().trim();
      const stdout = typeof e.stdout === "string" ? e.stdout.trim() : e.stdout?.toString().trim();
      const content =
        [stderr, stdout].filter(Boolean).join("\n") ||
        (err instanceof Error ? err.message : String(err));
      return { content, isError: true };
    }
  },
};
