import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const netTool: ToolProvider = {
  definition: {
    name: "net_tool",
    description: "Inspect open ports, active connections, IP config. Make HTTP requests with curl.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["ports", "connections", "ip", "curl"],
          description: "ports: listening ports; connections: active TCP; ip: interface config; curl: HTTP request",
        },
        url: { type: "string", description: "URL for curl operation" },
        curl_args: { type: "string", description: "Extra curl flags, e.g. '-H \"Authorization: Bearer ...\"'" },
      },
      required: ["operation"],
    },
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;

    try {
      switch (op) {
        case "ports":
          return { content: sh(getIsMac() ? `lsof -iTCP -sTCP:LISTEN -n -P` : `ss -tlnp`) };
        case "connections":
          return { content: sh(getIsMac() ? `netstat -an | grep -E "ESTABLISHED|LISTEN"` : `ss -tnp`) };
        case "ip":
          return { content: sh(getIsMac() ? `ifconfig` : `ip addr show`) };
        case "curl": {
          if (!input.url) return { content: "url required for curl", isError: true };
          const args = (input.curl_args as string) ?? "";
          return { content: sh(`curl -s ${args} "${input.url}"`, 30000) };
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
