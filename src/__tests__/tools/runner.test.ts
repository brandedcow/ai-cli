import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runToolCalls } from "../../tools/runner.js";
import type { PendingToolCall } from "../../tools/runner.js";

// Stub registry so tests don't hit real tools
vi.mock("../../tools/index.js", () => ({
  registry: {
    executeTool: vi.fn().mockResolvedValue({ content: "ok", isError: false }),
  },
  createToolContext: vi.fn().mockReturnValue({}),
}));

import { registry } from "../../tools/index.js";

const tool = (id: string): PendingToolCall => ({ id, name: "shell_exec", input: { command: "echo" } });

beforeEach(() => {
  vi.mocked(registry.executeTool).mockResolvedValue({ content: "ok", isError: false });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runToolCalls — allow", () => {
  it("executes all tools and returns results in order", async () => {
    const { results } = await runToolCalls([tool("a"), tool("b")]);
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe("a");
    expect(results[1].id).toBe("b");
    expect(results.every((r) => !r.isError)).toBe(true);
  });
});

describe("runToolCalls — decline", () => {
  it("declined first tool: all tools get placeholder results", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ action: "decline" });
    const { results, cancelRequested } = await runToolCalls(
      [tool("a"), tool("b"), tool("c")],
      undefined,
      onConfirm
    );
    expect(cancelRequested).toBe(true);
    // All three tools must have result entries (provider needs one per tool_use block)
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.isError)).toBe(true);
    expect(results[0].content).toContain("[cancelled]");
    expect(results[1].content).toContain("declined");
    expect(results[2].content).toContain("declined");
  });

  it("declined second tool: first tool executed, remaining get placeholders", async () => {
    const onConfirm = vi.fn()
      .mockResolvedValueOnce({ action: "allow" })
      .mockResolvedValueOnce({ action: "decline" });
    const { results, cancelRequested } = await runToolCalls(
      [tool("a"), tool("b"), tool("c")],
      undefined,
      onConfirm
    );
    expect(cancelRequested).toBe(true);
    expect(results).toHaveLength(3);
    expect(results[0].isError).toBe(false); // a was executed
    expect(results[1].isError).toBe(true);  // b was declined
    expect(results[2].isError).toBe(true);  // c was skipped
    expect(results[1].content).toContain("[cancelled]");
    expect(results[2].content).toContain("declined");
  });

  it("single tool declined: returns one placeholder result", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ action: "decline" });
    const { results } = await runToolCalls([tool("only")], undefined, onConfirm);
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe("only");
    expect(results[0].isError).toBe(true);
  });
});

describe("runToolCalls — discuss", () => {
  it("discuss tool and all following tools get placeholders", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ action: "discuss" });
    const { results, discussMsg } = await runToolCalls(
      [tool("x"), tool("y")],
      undefined,
      onConfirm
    );
    expect(discussMsg).toBeTruthy();
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.isError)).toBe(true);
  });
});

describe("runToolCalls — block action", () => {
  it("block action marks tool as denied with message", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ action: "block", message: "blocked by policy" });
    const { results } = await runToolCalls([tool("x")], undefined, onConfirm);
    expect(results).toHaveLength(1);
    expect(results[0].isError).toBe(true);
    expect(results[0].content).toBe("blocked by policy");
  });
});

describe("runToolCalls — allow with text", () => {
  it("allow with text appends user message", async () => {
    const onConfirm = vi.fn().mockResolvedValue({ action: "allow", text: "please use --dry-run" });
    const { results, userTexts } = await runToolCalls([tool("a")], undefined, onConfirm);
    expect(results[0].isError).toBe(false);
    expect(userTexts).toContain("User: please use --dry-run");
  });
});

describe("runToolCalls — no confirm callback", () => {
  it("allows all tools by default", async () => {
    const { results } = await runToolCalls([tool("a"), tool("b")]);
    expect(results).toHaveLength(2);
    expect(results.every((r) => !r.isError)).toBe(true);
  });
});
