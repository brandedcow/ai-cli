import type { Tool, OllamaTool } from "./types.js";
import { TOOLS } from "./definitions.js";

export * from "./types.js";
export * from "./helpers.js";
export * from "./definitions.js";
export * from "./execute.js";

export function toOllamaTools(tools: Tool[]): OllamaTool[] {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description ?? "",
      parameters: t.input_schema,
    },
  }));
}

export function getToolsDisplay(): string {
  return TOOLS.map((t) => {
    const schema = t.input_schema as {
      properties?: Record<string, { enum?: string[] }>;
    };
    const ops = schema.properties?.["operation"]?.enum;
    const nameLine = ops ? `${t.name}  [${ops.join("|")}]` : t.name;
    return `${nameLine}\n  ${t.description}`;
  }).join("\n\n");
}

export function getToolsSummary(): string {
  const summary = TOOLS.map((t) => `- **${t.name}**: ${t.description}`).join("\n");
  return `\n\n# AVAILABLE TOOLS\nYou have access to the following local tools. Use them proactively to fulfill the user's request. Choose the most efficient tool for each task.\n\n${summary}`;
}
