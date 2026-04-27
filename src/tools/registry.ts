import { resolve } from "path";
import { homedir, tmpdir } from "os";
import { isSafePath } from "../utils/paths.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "./types.js";
import { ToolValidationError } from "./utils/validate.js";
import { getToolContextCallbacks } from "./context_callbacks.js";
import * as handlers from "./handlers/index.js";

export class ToolRegistry {
  private tools: Map<string, ToolProvider> = new Map();

  constructor() {
    // Load built-in tools from the handlers/index.js barrel export
    Object.values(handlers).forEach((provider) => {
      if (this.isToolProvider(provider)) {
        this.register(provider);
      }
    });
  }

  private isToolProvider(obj: unknown): obj is ToolProvider {
    return (
      obj !== null &&
      typeof obj === "object" &&
      "definition" in obj &&
      typeof (obj as Record<string, unknown>).definition === "object" &&
      "execute" in obj &&
      typeof (obj as Record<string, unknown>).execute === "function"
    );
  }

  register(provider: ToolProvider): void {
    this.tools.set(provider.definition.name, provider);
  }

  unregister(name: string): void {
    this.tools.delete(name);
  }

  getTool(name: string): ToolProvider | undefined {
    return this.tools.get(name);
  }

  getAllTools(): ToolProvider[] {
    return Array.from(this.tools.values());
  }

  getAllDefinitions() {
    return this.getAllTools().map((p) => p.definition);
  }

  async executeTool(name: string, context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const provider = this.getTool(name);
    if (!provider) {
      return { content: `Unknown tool: ${name}`, isError: true };
    }
    try {
      return await provider.execute(context, input);
    } catch (err) {
      if (err instanceof ToolValidationError) {
        return { content: err.message, isError: true };
      }
      throw err;
    }
  }
}

/**
 * Creates a standard execution context for tools.
 */
export function createToolContext(
  signal?: AbortSignal, 
  cwd?: string,
  configDir?: string,
  tempDir?: string
): ToolContext {
  const finalCwd = cwd || process.cwd();
  const finalConfigDir = configDir || resolve(homedir(), ".ai-cli");
  const finalTempDir = tempDir || tmpdir();

  const { onEnterPlanMode, onActivateSkill } = getToolContextCallbacks();
  return {
    cwd: finalCwd,
    configDir: finalConfigDir,
    tempDir: finalTempDir,
    isSafePath: (path: string) => isSafePath(path, finalCwd, finalConfigDir, finalTempDir),
    signal,
    onEnterPlanMode,
    onActivateSkill,
  };
}

// Singleton registry for the CLI
export const registry = new ToolRegistry();
