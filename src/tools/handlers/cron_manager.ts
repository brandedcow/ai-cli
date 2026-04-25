import { sh } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const cronManagerTool: ToolProvider = {
  definition: {
    name: "cron_manager",
    description: "List, add, or remove crontab entries for scheduling background tasks.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["list", "add", "remove"],
          description: "list: show crontab; add: append entry; remove: delete line matching pattern",
        },
        schedule: { type: "string", description: "Cron schedule expression, e.g. '0 * * * *' (add only)" },
        command: { type: "string", description: "Command to schedule (add only)" },
        pattern: { type: "string", description: "String pattern to match and remove (remove only)" },
      },
      required: ["operation"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "list":
          return { content: sh(`crontab -l 2>/dev/null || echo "(no crontab)"`) };
        case "add": {
          if (!input.schedule || !input.command) return { content: "schedule and command required", isError: true };
          const entry = `${input.schedule} ${input.command}`;
          return { content: sh(`(crontab -l 2>/dev/null; echo "${entry}") | crontab -`) };
        }
        case "remove": {
          if (!input.pattern) return { content: "pattern required", isError: true };
          return { content: sh(`crontab -l 2>/dev/null | grep -v "${input.pattern}" | crontab -`) };
        }
        default:
          return { content: `Unknown operation: ${op}`, isError: true };
      }
    } catch (err) {
      return { 
        content: err instanceof Error ? err.message : String(err),
        isError: true 
      };
    }
  },
};
