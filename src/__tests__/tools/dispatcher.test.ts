import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registry, createToolContext, setSh, setIsMac, ToolValidationError } from "../../tools/index.js";
import type { ToolProvider } from "../../tools/index.js";

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext();
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSh((cmd) => `MOCK OUT: ${cmd}`);
  setIsMac(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("executeTool — dispatcher", () => {
  it("returns { ok, result } shape", async () => {
    const out = await exec("shell_exec", { command: "echo hi" });
    expect(out).toHaveProperty("ok");
    expect(out).toHaveProperty("result");
  });

  it("ok is boolean, result is string", async () => {
    const { ok, result } = await exec("shell_exec", { command: "echo hi" });
    expect(typeof ok).toBe("boolean");
    expect(typeof result).toBe("string");
  });

  it("unknown tool returns ok:false", async () => {
    const { ok, result } = await exec("nonexistent_tool", {});
    expect(ok).toBe(false);
    expect(result).toMatch(/unknown tool/i);
  });

  it("catches errors and returns ok:false", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- intentionally passing wrong type to test error handling
    const { ok, result } = await exec("file_manager", { operation: "read", path: 123 as any });
    expect(ok).toBe(false);
    expect(result).toBeDefined();
  });

  it("converts ToolValidationError from handler to ok:false without rethrowing", async () => {
    const validationTool: ToolProvider = {
      definition: {
        name: "validation_test_tool",
        description: "test",
        input_schema: { type: "object", properties: {} },
      },
      execute: async () => { throw new ToolValidationError("test validation failed"); },
    };
    registry.register(validationTool);
    try {
      const { ok, result } = await exec("validation_test_tool", {});
      expect(ok).toBe(false);
      expect(result).toBe("test validation failed");
    } finally {
      registry.unregister("validation_test_tool");
    }
  });

  it("rethrows non-ToolValidationError from handler", async () => {
    const errorTool: ToolProvider = {
      definition: {
        name: "error_test_tool",
        description: "test",
        input_schema: { type: "object", properties: {} },
      },
      execute: async () => { throw new TypeError("unexpected"); },
    };
    registry.register(errorTool);
    try {
      await expect(exec("error_test_tool", {})).rejects.toThrow(TypeError);
    } finally {
      registry.unregister("error_test_tool");
    }
  });
});
