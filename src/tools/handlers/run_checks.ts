import { readFileSync } from "fs";
import { join } from "path";
import { spawnSync } from "child_process";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

const SCRIPT_PRIORITY = ["typecheck", "build", "test"];
const MAX_OUTPUT_LINES = 100;

function detectCommands(cwd: string): string[] {
  try {
    const pkg = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
    const scripts: Record<string, string> = pkg.scripts ?? {};
    return SCRIPT_PRIORITY
      .filter((name) => name in scripts)
      .map((name) => `npm run ${name}`);
  } catch {
    return [];
  }
}

export const runChecksTool: ToolProvider = {
  definition: {
    name: "run_checks",
    description:
      "Run project verification commands (type-check, build, tests). " +
      "Stops at first failure and returns its output. " +
      "If no commands provided, auto-detects from package.json scripts.",
    input_schema: {
      type: "object",
      properties: {
        commands: {
          type: "array",
          items: { type: "string" },
          description: "Commands to run in order. Defaults to auto-detected npm scripts.",
        },
      },
    },
  },
  label(input: ToolInput): string {
    const cmds = input.commands as string[] | undefined;
    return cmds?.length ? `run_checks: ${cmds.join(", ")}` : "run_checks";
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const commands =
      (input.commands as string[] | undefined)?.length
        ? (input.commands as string[])
        : detectCommands(context.cwd);

    if (commands.length === 0) {
      return {
        content:
          "run_checks: no commands provided and no recognizable scripts found in package.json",
        isError: true,
      };
    }

    const lines: string[] = [];

    for (const cmd of commands) {
      // Use spawnSync (not sh()) — sh() swallows exit codes, we need them for pass/fail.
      const result = spawnSync(cmd, {
        cwd: context.cwd,
        encoding: "utf8",
        timeout: 60_000,
        shell: true,
      });

      // Handle spawnSync-level errors (ENOENT, ETIMEDOUT, etc.)
      if (result.error) {
        lines.push(`[${cmd}] ✗ failed (${result.error.message})`);
        return { content: lines.join("\n"), isError: true };
      }

      const passed = result.status === 0;
      lines.push(
        `[${cmd}] ${passed ? "✓ passed" : `✗ failed (exit ${result.status ?? "?"})`}`
      );

      if (!passed) {
        const rawOutput = [result.stdout, result.stderr]
          .filter(Boolean)
          .join("\n")
          .trim();
        const outputLines = rawOutput.split("\n");
        const truncated =
          outputLines.length > MAX_OUTPUT_LINES
            ? [
                ...outputLines.slice(0, MAX_OUTPUT_LINES),
                `... (${outputLines.length - MAX_OUTPUT_LINES} more lines truncated)`,
              ]
            : outputLines;
        lines.push("--- output ---", ...truncated);
        return { content: lines.join("\n"), isError: true };
      }
    }

    return { content: lines.join("\n") };
  },
};
