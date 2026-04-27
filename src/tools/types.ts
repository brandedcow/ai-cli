import type Anthropic from "@anthropic-ai/sdk";

export type Tool = Anthropic.Tool;

export type ToolStatus = "success" | "denied" | "error";

export type ToolInput = Record<string, unknown>;

/**
 * Structured result from a tool execution.
 * Differentiates between content and operational errors.
 */
export interface ToolResult {
  content: string;
  isError?: boolean;
}

/**
 * Execution context provided to every tool.
 * Allows tools to remain agnostic of globals like process.cwd().
 */
export interface ToolContext {
  cwd: string;
  configDir: string;
  tempDir: string;
  isSafePath: (path: string) => boolean;
  signal?: AbortSignal;
  onEnterPlanMode?: () => void;
  onActivateSkill?: (name: string) => void;
}

/**
 * A self-contained tool module combining its schema and execution logic.
 */
export interface ToolProvider {
  definition: Tool;
  execute: (context: ToolContext, input: ToolInput) => Promise<ToolResult>;
  label?: (input: ToolInput) => string;
}
