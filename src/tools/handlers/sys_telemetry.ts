import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const sysTelemetryTool: ToolProvider = {
  definition: {
    name: "sys_telemetry",
    description: "Real-time CPU, RAM, and Disk usage stats. System health check.",
    input_schema: {
      type: "object",
      properties: {
        metric: {
          type: "string",
          enum: ["cpu", "ram", "disk", "all"],
          description: "Which metric to retrieve",
        },
      },
      required: ["metric"],
    },
  },
  label(input: ToolInput): string {
    return String(input.metric ?? "telemetry");
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const metric = input.metric as string;
    const parts: string[] = [];

    try {
      if (metric === "cpu" || metric === "all") {
        if (getIsMac()) {
          parts.push("=== CPU ===\n" + sh(`top -l 1 -n 0 | grep -E "^CPU"`));
        } else {
          parts.push("=== CPU ===\n" + sh(`top -bn1 | grep -E "^%Cpu"`));
        }
      }

      if (metric === "ram" || metric === "all") {
        if (getIsMac()) {
          parts.push("=== RAM ===\n" + sh(`vm_stat | head -10`));
        } else {
          parts.push("=== RAM ===\n" + sh(`free -h`));
        }
      }

      if (metric === "disk" || metric === "all") {
        parts.push("=== DISK ===\n" + sh(`df -h`));
      }

      return { content: parts.join("\n\n") || "(no data)" };
    } catch (err) {
      return { 
        content: err instanceof Error ? err.message : String(err),
        isError: true 
      };
    }
  },
};
