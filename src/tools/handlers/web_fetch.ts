import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

const MAX_BODY_CHARS = 50_000;

export const webFetchTool: ToolProvider = {
  definition: {
    name: "web_fetch",
    description: "Fetch a URL and return its content. Supports GET and POST.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL to fetch" },
        method: {
          type: "string",
          enum: ["GET", "POST"],
          description: "HTTP method (default: GET)",
        },
        headers: {
          type: "object",
          description: "Request headers as key-value pairs",
        },
        body: { type: "string", description: "Request body (POST only)" },
      },
      required: ["url"],
    },
  },
  label(input: ToolInput): string {
    return `fetch ${input.url}`;
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const url = input.url as string;
    const method = (input.method as string | undefined) ?? "GET";
    const headers = input.headers as Record<string, string> | undefined;
    const body = input.body as string | undefined;

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: method === "POST" ? body : undefined,
        signal: context.signal,
      });
      const text = await response.text();
      const truncated = text.length > MAX_BODY_CHARS
        ? text.slice(0, MAX_BODY_CHARS) + "\n... (truncated)"
        : text;
      return {
        content: `HTTP ${response.status} ${response.statusText}\n\n${truncated}`,
        isError: !response.ok,
      };
    } catch (err) {
      return { content: err instanceof Error ? err.message : String(err), isError: true };
    }
  },
};
