import { resolve } from "path";
import { homedir, tmpdir } from "os";
import { isSafePath } from "../utils/paths.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "./types.js";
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

  private isToolProvider(obj: any): obj is ToolProvider {
    return obj && typeof obj.definition === "object" && typeof obj.execute === "function";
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
    return provider.execute(context, input);
  }
}

/**
 * Creates a standard execution context for tools.
 */
export function createToolContext(signal?: AbortSignal): ToolContext {
  return {
    cwd: process.cwd(),
    configDir: resolve(homedir(), ".ai-cli"),
    tempDir: tmpdir(),
    isSafePath: (path: string) => isSafePath(path),
    signal,
  };
}

// Singleton registry for the CLI
export const registry = new ToolRegistry();
