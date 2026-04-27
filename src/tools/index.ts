import { registry } from "./registry.js";
import type { ToolInput } from "./types.js";

export * from "./types.js";
export * from "./helpers.js";
export * from "./registry.js";
export { ToolValidationError } from "./utils/validate.js";

export function getToolLabel(name: string, input: ToolInput): string {
  const provider = registry.getTool(name);
  if (provider?.label) return provider.label(input);
  const entries = Object.entries(input)
    .map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`)
    .join(" ");
  return entries ? `${name}: ${entries}` : name;
}

export function getToolsDisplay(): string {
  return registry.getAllDefinitions().map((t) => {
    const schema = t.input_schema as {
      type: string;
      properties?: Record<string, { enum?: string[] }>;
    };
    const ops = schema?.properties?.["operation"]?.enum;
    const nameLine = ops ? `${t.name}  [${ops.join("|")}]` : t.name;
    return `${nameLine}\n  ${t.description}`;
  }).join("\n\n");
}

export function getToolsSummary(): string {
  const summary = registry.getAllDefinitions().map((t) => `- **${t.name}**: ${t.description}`).join("\n");
  return `\n\n# AVAILABLE TOOLS\nYou have access to the following local tools. Use them proactively to fulfill the user's request. Choose the most efficient tool for each task.\n\n${summary}`;
}
