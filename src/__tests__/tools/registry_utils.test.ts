import { describe, it } from "vitest";
import { registry, getToolsSummary } from "../../tools/index.js";
import { toOllamaTools } from "../../providers/ollama/api.js";

describe("toOllamaTools & getToolsSummary", () => {
  it("smoke tests", () => {
    toOllamaTools(registry.getAllDefinitions());
    getToolsSummary();
  });
});
