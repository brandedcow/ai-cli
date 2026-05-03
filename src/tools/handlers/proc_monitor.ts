import { spawnSafe } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

const ALLOWED_SIGNALS = ["SIGTERM", "SIGKILL", "SIGINT", "SIGHUP", "SIGQUIT"];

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
        signal: {
          type: "string",
          description: `Kill signal (default SIGTERM). Allowed: ${ALLOWED_SIGNALS.join(", ")}`,
        },
      },
      required: ["operation"],
    },
  },
  label(input: ToolInput): string {
    const op = String(input.operation ?? "list");
    const parts: string[] = [op];
    if (input.pid) parts.push(`pid=${input.pid}`);
    if (input.name) parts.push(String(input.name));
    return parts.join(" ");
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "list": {
          const r = spawnSafe("ps", ["aux"]);
          if (r.exitCode !== 0) return { content: r.stderr || "ps error", isError: true };
          if (!input.name) return { content: r.stdout };
          // Filter in JS — no shell grep injection
          const lines = r.stdout.split("\n");
          const header = lines[0] ?? "";
          const nameFilter = (input.name as string).toLowerCase();
          const matches = lines.slice(1).filter((l) => l.toLowerCase().includes(nameFilter));
          return { content: [header, ...matches].join("\n") || "(no processes)" };
        }
        case "inspect": {
          if (input.pid) {
            const r = spawnSafe("ps", [
              "-p", String(input.pid),
              "-o", "pid,ppid,user,%cpu,%mem,stat,command",
            ]);
            return { content: r.stdout || "(no process)", isError: r.exitCode !== 0 };
          }
          if (input.name) {
            const r = spawnSafe("ps", ["aux"]);
            if (r.exitCode !== 0) return { content: r.stderr || "ps error", isError: true };
            const lines = r.stdout.split("\n");
            const header = lines[0] ?? "";
            const nameFilter = (input.name as string).toLowerCase();
            const matches = lines
              .slice(1)
              .filter((l) => l.toLowerCase().includes(nameFilter));
            return { content: [header, ...matches].join("\n") || "(no match)" };
          }
          return { content: "Provide pid or name", isError: true };
        }
        case "kill": {
          if (!input.pid) return { content: "pid required to kill", isError: true };
          const sig = (input.signal as string | undefined) ?? "SIGTERM";
          if (!ALLOWED_SIGNALS.includes(sig)) {
            return {
              content: `Invalid signal "${sig}". Allowed: ${ALLOWED_SIGNALS.join(", ")}`,
              isError: true,
            };
          }
          const r = spawnSafe("kill", [`-${sig}`, String(input.pid)]);
          return {
            content: r.stdout || `Sent ${sig} to PID ${input.pid}`,
            isError: r.exitCode !== 0,
          };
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
