import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const logStreamerTool: ToolProvider = {
  definition: {
    name: "log_streamer",
    description: "Tail and grep system or application logs for real-time debugging.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["tail", "grep", "tail_grep"],
          description: "tail: last N lines; grep: search pattern; tail_grep: tail then filter",
        },
        log_file: { type: "string", description: "Path to log file, or 'syslog'/'system' for OS log" },
        lines: { type: "number", description: "Number of lines to tail (default 50)" },
        pattern: { type: "string", description: "Grep pattern (grep/tail_grep only)" },
      },
      required: ["operation", "log_file"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const lines = typeof input.lines === "number" ? input.lines : 50;
    const pattern = input.pattern as string | undefined;

    let logPath = input.log_file as string;
    if (logPath === "syslog" || logPath === "system") {
      logPath = getIsMac() ? "/var/log/system.log" : "/var/log/syslog";
    }

    try {
      switch (op) {
        case "tail":
          return { content: sh(`tail -n ${lines} "${logPath}"`) };
        case "grep":
          if (!pattern) return { content: "pattern required for grep", isError: true };
          return { content: sh(`grep -i "${pattern}" "${logPath}" | tail -n ${lines}`) };
        case "tail_grep":
          if (!pattern) return { content: "pattern required for tail_grep", isError: true };
          return { content: sh(`tail -n ${lines} "${logPath}" | grep -i "${pattern}"`) };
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
