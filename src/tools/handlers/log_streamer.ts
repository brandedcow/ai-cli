import { spawnSafe, getIsMac } from "../helpers.js";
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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "tail");
    const file = String(input.log_file ?? "");
    const pat = input.pattern ? ` '${input.pattern}'` : "";
    return `${op} ${file}${pat}`.trim();
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const lineCount = typeof input.lines === "number" ? input.lines : 50;
    const pattern = input.pattern as string | undefined;

    let logPath = input.log_file as string;
    if (logPath === "syslog" || logPath === "system") {
      logPath = getIsMac() ? "/var/log/system.log" : "/var/log/syslog";
    }

    try {
      switch (op) {
        case "tail": {
          const r = spawnSafe("tail", ["-n", String(lineCount), logPath]);
          return { content: r.stdout || "(no output)", isError: r.exitCode !== 0 };
        }
        case "grep": {
          if (!pattern) return { content: "pattern required for grep", isError: true };
          // -F treats pattern as literal string (no shell metacharacter expansion)
          const r = spawnSafe("grep", ["-i", "-F", pattern, logPath]);
          // grep exits 1 for no matches — not an error
          if (r.exitCode > 1) return { content: r.stderr || "grep error", isError: true };
          const matched = r.stdout.split("\n").filter(Boolean).slice(-lineCount);
          return { content: matched.join("\n") || "(no matches)" };
        }
        case "tail_grep": {
          if (!pattern) return { content: "pattern required for tail_grep", isError: true };
          const tailResult = spawnSafe("tail", ["-n", String(lineCount), logPath]);
          if (tailResult.exitCode !== 0) {
            return { content: tailResult.stderr || "tail error", isError: true };
          }
          // Filter in JS — avoids piping pattern through grep shell
          const lowerPattern = pattern.toLowerCase();
          const filtered = tailResult.stdout
            .split("\n")
            .filter((line) => line.toLowerCase().includes(lowerPattern));
          return { content: filtered.join("\n") || "(no matches)" };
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
