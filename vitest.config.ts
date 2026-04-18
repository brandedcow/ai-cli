import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: ["dist/**", "node_modules/**"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "src/**/*.tsx"],
      exclude: ["src/__tests__/**", "src/index.ts"],
      thresholds: {
        statements: 72,
        branches: 67,
        functions: 68,
        lines: 75,
      },
    },
  },
});
