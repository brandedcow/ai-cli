import { sh, spawnSafe, getIsMac } from "../helpers.js";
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
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    return input.url ? `${op} ${input.url}` : op;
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
          const url = input.url as string | undefined;
          if (!url) return { content: "url required for curl", isError: true };
          // Split curl_args on whitespace — no shell, so no injection risk
          const extraArgs = input.curl_args
            ? (input.curl_args as string).split(/\s+/).filter(Boolean)
            : [];
          // "--" separates flags from the URL, preventing URL-as-flag injection
          const r = spawnSafe("curl", ["-s", ...extraArgs, "--", url], { timeout: 30000 });
          const content = [r.stdout, r.stderr].filter(Boolean).join("\n") || "(no output)";
          return { content, isError: r.exitCode !== 0 };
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
