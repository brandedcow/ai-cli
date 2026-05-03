import { unlinkSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { writeAtomicSync } from "../../utils/fs.js";
import { spawnSafe } from "../helpers.js";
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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    if (op === "add") return `cron add ${input.schedule ?? ""} ${input.command ?? ""}`.trim();
    if (op === "remove") return `cron remove ${input.pattern ?? ""}`.trim();
    return "cron list";
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "list": {
          const r = spawnSafe("crontab", ["-l"]);
          return { content: r.exitCode === 0 ? (r.stdout || "(no crontab)") : "(no crontab)" };
        }
        case "add": {
          if (!input.schedule || !input.command) {
            return { content: "schedule and command required", isError: true };
          }
          const entry = `${input.schedule as string} ${input.command as string}`;

          // Read existing crontab (may be empty / not exist)
          const listResult = spawnSafe("crontab", ["-l"]);
          const existing = listResult.exitCode === 0 ? listResult.stdout : "";

          // Append entry and reinstall via temp file (avoids shell injection)
          const newContent = existing ? `${existing}\n${entry}\n` : `${entry}\n`;
          const tmpFile = join(tmpdir(), `ai-cli-cron-${Date.now()}.txt`);
          writeAtomicSync(tmpFile, newContent);
          try {
            const r = spawnSafe("crontab", [tmpFile]);
            if (r.exitCode !== 0) {
              return { content: r.stderr || "crontab install failed", isError: true };
            }
            return { content: `Added cron entry: ${entry}` };
          } finally {
            try { unlinkSync(tmpFile); } catch { /* ignore cleanup error */ }
          }
        }
        case "remove": {
          if (!input.pattern) return { content: "pattern required", isError: true };
          const pattern = input.pattern as string;

          const listResult = spawnSafe("crontab", ["-l"]);
          if (listResult.exitCode !== 0) return { content: "(no crontab)" };

          // Filter matching lines in JS — no shell grep injection
          const filtered = listResult.stdout
            .split("\n")
            .filter((line) => !line.includes(pattern))
            .join("\n");

          const tmpFile = join(tmpdir(), `ai-cli-cron-${Date.now()}.txt`);
          writeAtomicSync(tmpFile, filtered ? `${filtered}\n` : "");
          try {
            const r = spawnSafe("crontab", [tmpFile]);
            if (r.exitCode !== 0) {
              return { content: r.stderr || "crontab install failed", isError: true };
            }
            return { content: `Removed cron entries matching: ${pattern}` };
          } finally {
            try { unlinkSync(tmpFile); } catch { /* ignore cleanup error */ }
          }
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
