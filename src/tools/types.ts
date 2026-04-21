import type Anthropic from "@anthropic-ai/sdk";

export type Tool = Anthropic.Tool;

export type ToolStatus = "success" | "denied" | "error";

export interface OllamaTool {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

export type ToolInput = Record<string, unknown>;
