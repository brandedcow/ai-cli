import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAgentLoop } from "../../core/runner.js";
import { registry } from "../../tools/index.js";
import { MAX_LOOP_ITERATIONS } from "../../core/config.js";

vi.mock("../../tools/index.js", async () => {
  const actual = await vi.importActual<typeof import("../../tools/index.js")>("../../tools/index.js");
  return {
    ...actual,
    registry: {
      ...actual.registry,
      executeTool: vi.fn(),
    },
    createToolContext: vi.fn((signal) => ({ signal })),
  };
});

describe("runAgentLoop — Layer 1 (State Machine)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic test message accumulator
  const addAssistantTurn = (msgs: any[], text: string, thought: string, toolCalls: any[]) => {
    return [...msgs, { role: "assistant", content: text, thought, tool_calls: toolCalls }];
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic test message accumulator
  const addToolResults = (msgs: any[], results: any[]) => {
    return [...msgs, ...results.map(r => ({ role: "tool", id: r.id, content: r.content }))];
  };

  it("Happy Path: executes 2-turn sequence successfully", async () => {
    const singleTurn = vi.fn()
      .mockResolvedValueOnce({
        text: "Thinking about tool...",
        thought: "I need to run echo",
        toolCalls: [{ id: "c1", name: "shell_exec", input: { command: "echo hi" } }]
      })
      .mockResolvedValueOnce({
        text: "Echo finished. Here is the output: hi",
        thought: "Tool done",
        toolCalls: []
      });

    vi.mocked(registry.executeTool).mockResolvedValue({ content: "hi", isError: false });

    const result = await runAgentLoop(
      [{ role: "user", content: "run echo" }],
      singleTurn,
      addAssistantTurn,
      addToolResults,
      {}
    );

    expect(result.text).toBe("Echo finished. Here is the output: hi");
    expect(singleTurn).toHaveBeenCalledTimes(2);
    expect(registry.executeTool).toHaveBeenCalledWith("shell_exec", expect.anything(), { command: "echo hi" });
    // 1. Initial: user
    // 2. Turn 1 adds assistant turn: user, assistant
    // 3. Tool results added: user, assistant, tool
    // 4. Turn 2 adds assistant turn: user, assistant, tool, assistant
    expect(result.messages).toHaveLength(4);
  });

  it("Tool Error: feeds managed error back to the agent", async () => {
    const singleTurn = vi.fn()
      .mockResolvedValueOnce({
        text: "Running bad command",
        thought: "Trying rm /",
        toolCalls: [{ id: "c1", name: "shell_exec", input: { command: "rm /" } }]
      })
      .mockResolvedValueOnce({
        text: "Sorry, that failed.",
        thought: "It error'd",
        toolCalls: []
      });

    vi.mocked(registry.executeTool).mockResolvedValue({ content: "Permission denied", isError: true });

    const result = await runAgentLoop(
      [{ role: "user", content: "delete root" }],
      singleTurn,
      addAssistantTurn,
      addToolResults,
      {}
    );

    expect(singleTurn).toHaveBeenCalledTimes(2);
    // Second call should have received the tool error message
    const secondTurnMsgs = singleTurn.mock.calls[1][0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic mock message shape
    expect(secondTurnMsgs.find((m: any) => m.role === "tool").content).toBe("Permission denied");
    expect(result.text).toBe("Sorry, that failed.");
  });

  it("System Crash: catches unexpected tool exceptions and feeds error back", async () => {
    const singleTurn = vi.fn()
      .mockResolvedValueOnce({
        text: "Running tool",
        thought: "Crash incoming",
        toolCalls: [{ id: "c1", name: "shell_exec", input: { command: "boom" } }]
      })
      .mockResolvedValueOnce({
        text: "I handled the crash",
        thought: "Done",
        toolCalls: []
      });

    vi.mocked(registry.executeTool).mockRejectedValue(new Error("Registry Exploded"));

    const result = await runAgentLoop(
      [],
      singleTurn,
      addAssistantTurn,
      addToolResults,
      {}
    );

    expect(singleTurn).toHaveBeenCalledTimes(2);
    const secondTurnMsgs = singleTurn.mock.calls[1][0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic mock message shape
    const toolMsg = secondTurnMsgs.find((m: any) => m.role === "tool");
    expect(toolMsg.content).toContain('Unexpected error executing tool "shell_exec": Registry Exploded');
    expect(result.text).toBe("I handled the crash");
  });

  it("Iteration Cap: stops after MAX_LOOP_ITERATIONS", async () => {
    const singleTurn = vi.fn().mockResolvedValue({
      text: "Infinite loop",
      thought: "Again",
      toolCalls: [{ id: "c1", name: "shell_exec", input: {} }]
    });

    vi.mocked(registry.executeTool).mockResolvedValue({ content: "ok", isError: false });

    const result = await runAgentLoop(
      [],
      singleTurn,
      addAssistantTurn,
      addToolResults,
      {}
    );

    expect(singleTurn).toHaveBeenCalledTimes(MAX_LOOP_ITERATIONS);
    expect(result.text).toBe(""); // Loop broke, never reached final answer
  });

  describe("Approval Workflow", () => {
    it("Decline: halts the loop and does not execute tools", async () => {
      const singleTurn = vi.fn().mockResolvedValue({
        text: "I want to delete files",
        thought: "Dangerous action",
        toolCalls: [{ id: "c1", name: "shell_exec", input: { command: "rm -rf /" } }]
      });

      const onToolConfirm = vi.fn().mockResolvedValue({ action: "decline" });

      const result = await runAgentLoop(
        [],
        singleTurn,
        addAssistantTurn,
        addToolResults,
        { onToolConfirm }
      );

      expect(registry.executeTool).not.toHaveBeenCalled();
      expect(singleTurn).toHaveBeenCalledTimes(1);
      expect(result.messages).toHaveLength(1); // just assistant turn
    });

    it("Decline: halts the loop via decline (same as explicit decline)", async () => {
      const singleTurn = vi.fn().mockResolvedValue({
        text: "I want to delete files",
        thought: "Dangerous action",
        toolCalls: [{ id: "c1", name: "shell_exec", input: { command: "rm -rf /" } }]
      });

      const onToolConfirm = vi.fn().mockResolvedValue({ action: "decline" });

      const result = await runAgentLoop(
        [],
        singleTurn,
        addAssistantTurn,
        addToolResults,
        { onToolConfirm }
      );

      expect(registry.executeTool).not.toHaveBeenCalled();
      expect(singleTurn).toHaveBeenCalledTimes(1);
      expect(result.messages).toHaveLength(1);
    });
  });

  it("Abort Signal: stops loop between turns when signal is aborted", async () => {
    const controller = new AbortController();
    
    const singleTurn = vi.fn()
      .mockResolvedValueOnce({
        text: "First turn",
        thought: "Thinking...",
        toolCalls: [{ id: "c1", name: "shell_exec", input: {} }]
      })
      .mockImplementation(async () => {
        // This second turn shouldn't be reached if we abort after the first turn's tools
        return { text: "Second turn", thought: "", toolCalls: [] };
      });

    vi.mocked(registry.executeTool).mockImplementation(async () => {
      controller.abort(); // Abort during tool execution
      return { content: "tool output", isError: false };
    });

    const result = await runAgentLoop(
      [],
      singleTurn,
      addAssistantTurn,
      addToolResults,
      { signal: controller.signal }
    );

    // 1. Turn 1 happens
    // 2. Assistant msg added
    // 3. Tool runs & aborts
    // 4. Loop breaks because signal is aborted
    expect(singleTurn).toHaveBeenCalledTimes(1);
    expect(registry.executeTool).toHaveBeenCalledTimes(1);
    expect(result.messages).toHaveLength(1); // only assistant msg
  });
});
