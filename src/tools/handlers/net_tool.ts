import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const netTool: ToolProvider = {
  definition: {
    name: "net_tool",
    description: "Inspect open ports, active connections, and IP config. For HTTP requests use web_fetch.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["ports", "connections", "ip"],
          description: "ports: listening ports; connections: active TCP; ip: interface config",
        },
      },
      required: ["operation"],
    },
  },
  label(input: ToolInput): string {
    return String(input.operation ?? "");
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "ports":
          return { content: sh(getIsMac() ? `lsof -iTCP -sTCP:LISTEN -n -P` : `ss -tlnp`) };
        case "connections":
          return { content: sh(getIsMac() ? `netstat -an | grep -E "ESTABLISHED|LISTEN"` : `ss -tnp`) };
        case "ip":
          return { content: sh(getIsMac() ? `ifconfig` : `ip addr show`) };
        default:
          return { content: `Unknown operation: ${op}`, isError: true };
      }
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
