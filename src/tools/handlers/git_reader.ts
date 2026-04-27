import { spawnSync } from "child_process";
import { ToolProvider, ToolInput, ToolResult } from "../types.js";

export const gitReaderTool: ToolProvider = {
  definition: {
    name: "git_reader",
    description: "Read-only git operations: status, log, diff, show, blame",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["status", "log", "diff", "show", "blame"],
          description: "Git operation to perform",
        },
        args: {
          type: "string",
          description: "Arguments for the git operation",
        },
      },
      required: ["operation"],
    },
  },
  label(input: ToolInput): string {
    return `git ${input.operation}${input.args ? " " + input.args : ""}`;
  },
  async execute(context, input): Promise<ToolResult> {
    const operation = input.operation as string;
    const rawArgs = (input.args as string) || "";

    // Quote-aware argument parsing
    const parsedArgs: string[] = [];
    let currentArg = "";
    let inQuotes = false;
    let quoteChar = "";

    for (let i = 0; i < rawArgs.length; i++) {
      const char = rawArgs[i];
      if ((char === '"' || char === "'") && (!inQuotes || char === quoteChar)) {
        if (inQuotes) {
          inQuotes = false;
          quoteChar = "";
        } else {
          inQuotes = true;
          quoteChar = char;
        }
      } else if (char === " " && !inQuotes) {
        if (currentArg) {
          parsedArgs.push(currentArg);
          currentArg = "";
        }
      } else {
        currentArg += char;
      }
    }
    if (currentArg) parsedArgs.push(currentArg);

    // Safety check: prevent operations on files outside workspace
    for (const arg of parsedArgs) {
      if (arg.includes("/") || arg.includes("..")) {
        // Strip leading flags (e.g. --output=) or assignments (e.g. CC=gcc)
        const cleanPath = arg.replace(/^-+[^=]*=/, "").replace(/^[^=]*=/, "");
        if (!context.isSafePath(cleanPath)) {
          return { content: `Access denied to path: ${arg}`, isError: true };
        }
      }
    }

    // Apply defaults
    const finalArgs: string[] = [operation];
    if (operation === "status" && parsedArgs.length === 0) {
      finalArgs.push("--short");
    } else if (operation === "log" && parsedArgs.length === 0) {
      finalArgs.push("--oneline", "-20");
    } else {
      finalArgs.push(...parsedArgs);
    }

    try {
      const result = spawnSync("git", finalArgs, {
        cwd: context.cwd,
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024, // 10MB
      });

      if (result.error) {
        return { content: `Error executing git: ${result.error.message}`, isError: true };
      }

      if (result.status !== 0) {
        return { content: result.stderr || `Git exited with code ${result.status}`, isError: true };
      }

      let output = result.stdout || "(no output)";
      const lines = output.split("\n");
      if (lines.length > 1000) {
        output = lines.slice(0, 1000).join("\n") + "\n... (truncated output)";
      }

      return { content: output };
    } catch (err) {
      return { content: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`, isError: true };
    }
  },
};
