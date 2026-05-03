import { sh, getIsMac } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const svcControlTool: ToolProvider = {
  definition: {
    name: "svc_control",
    description: "Manage system daemons via launchctl (macOS) or systemctl (Linux). Start, stop, restart, status.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["start", "stop", "restart", "status", "list"],
          description: "Service operation",
        },
        service: { type: "string", description: "Service name or label (not required for list)" },
      },
      required: ["operation"],
    },
  },
  label(input: ToolInput): string {
    const op = String(input.operation ?? "");
    return input.service ? `${op} ${input.service}` : op;
  },
  async execute(_context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const op = input.operation as string;
    const svc = input.service as string | undefined;

    try {
      if (getIsMac()) {
        switch (op) {
          case "list":
            return { content: sh(`launchctl list`) };
          case "status":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`launchctl list | grep "${svc}"`) };
          case "start":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`launchctl start "${svc}"`) };
          case "stop":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`launchctl stop "${svc}"`) };
          case "restart":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`launchctl stop "${svc}" && launchctl start "${svc}"`) };
        }
      } else {
        switch (op) {
          case "list":
            return { content: sh(`systemctl list-units --type=service --state=running`) };
          case "status":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`systemctl status "${svc}"`) };
          case "start":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`systemctl start "${svc}"`) };
          case "stop":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`systemctl stop "${svc}"`) };
          case "restart":
            if (!svc) return { content: "service required", isError: true };
            return { content: sh(`systemctl restart "${svc}"`) };
        }
      }
      return { content: `Unknown operation: ${op}`, isError: true };
    } catch (err) {
      return { 
        content: err instanceof Error ? err.message : String(err),
        isError: true 
      };
    }
  },
};
