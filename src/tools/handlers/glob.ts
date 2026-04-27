import { spawnSafe } from "../helpers.js";
import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const globTool: ToolProvider = {
  definition: {
    name: "glob",
    description: "Find files by name pattern. Supports glob syntax like **/*.ts or src/**/*.test.tsx. Excludes node_modules and .git.",
    input_schema: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Glob pattern, e.g. '**/*.ts' or 'src/**/*.test.tsx'" },
        cwd: { type: "string", description: "Directory to search in (default: current directory)" },
      },
      required: ["pattern"],
    },
  },
  label(input: ToolInput): string {
    return `glob ${input.pattern}`;
  },
  async execute(context: ToolContext, input: ToolInput): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchCwd = (input.cwd as string | undefined) ?? context.cwd;

    // Decompose glob pattern into a find-compatible form.
    // e.g. "**/*.ts"         → dir=".", name="*.ts", recursive
    // e.g. "src/**/*.tsx"   → dir="src", name="*.tsx", recursive
    // e.g. "*.md"           → dir=".", name="*.md", maxdepth=1
    const parts = pattern.split("/");
    const namePart = parts[parts.length - 1];
    const hasDoubleStar = pattern.includes("**");
    const pathParts = parts.slice(0, -1).filter((p) => p !== "**" && p !== ".");
    const searchDir = pathParts.length > 0 ? pathParts.join("/") : ".";

    const args: string[] = [searchDir];
    if (!hasDoubleStar) args.push("-maxdepth", "1");
    args.push(
      "-name", namePart,
      "-not", "-path", "*/node_modules/*",
      "-not", "-path", "*/.git/*",
    );

    const r = spawnSafe("find", args, { cwd: searchCwd });
    if (r.exitCode !== 0 && r.stderr) {
      return { content: r.stderr, isError: true };
    }
    const files = r.stdout.split("\n").filter(Boolean).sort();
    return { content: files.length > 0 ? files.join("\n") : "No files found" };
  },
};
