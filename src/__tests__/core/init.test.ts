import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { mockInitState } = vi.hoisted(() => ({
  mockInitState: { shouldFail: false }
}));

vi.mock("fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("fs")>();
  return {
    ...actual,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- fs mock requires any for options
    mkdirSync: (path: string, options?: any) => {
      if (mockInitState.shouldFail) throw new Error("perm error");
      return actual.mkdirSync(path, options);
    }
  };
});

// Import functions AFTER mock
import { initAiCliDir } from "../../core/persona.js";
import { initSkillsDir } from "../../core/skills.js";

describe("Initialization", () => {
  beforeEach(() => {
    mockInitState.shouldFail = false;
  });

  afterEach(() => {
    mockInitState.shouldFail = false;
  });

  it("initAiCliDir throws on error", () => {
    mockInitState.shouldFail = true;
    expect(() => initAiCliDir()).toThrow("Cannot create");
  });

  it("initSkillsDir throws on error", () => {
    mockInitState.shouldFail = true;
    expect(() => initSkillsDir()).toThrow("Cannot create");
  });
});
