import { sh } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const procMonitorTool: ToolProvider = {
  definition: {
    name: "proc_monitor",
    description: "List, inspect, and kill processes. Resource management.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["list", "inspect", "kill"],
          description: "list: all processes; inspect: details for pid/name; kill: terminate by pid",
        },
        pid: { type: "number", description: "Process ID (inspect/kill)" },
        name: { type: "string", description: "Process name filter (list/inspect)" },
        signal: { type: "string", description: "Kill signal, e.g. SIGTERM, SIGKILL (default SIGTERM)" },
      },
      required: ["operation"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "list": {
          const filter = input.name ? `| grep -i "${input.name}"` : "";
          return { content: sh(`ps aux ${filter}`) };
        }
        case "inspect": {
          if (input.pid) return { content: sh(`ps -p ${input.pid} -o pid,ppid,user,%cpu,%mem,stat,command`) };
          if (input.name) return { content: sh(`ps aux | grep -i "${input.name}" | grep -v grep`) };
          return { content: "Provide pid or name", isError: true };
        }
        case "kill": {
          if (!input.pid) return { content: "pid required to kill", isError: true };
          const sig = (input.signal as string) ?? "SIGTERM";
          return { content: sh(`kill -${sig} ${input.pid}`) };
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
