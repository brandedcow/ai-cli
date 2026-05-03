import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAgentLoop } from "../../core/runner.js";
import { registry } from "../../tools/index.js";
import type { Provider, ProviderMessage, StreamResult, ToolConfirmAction } from "../../providers/types.js";
import type { PendingToolCall } from "../../tools/runner.js";

// Mock Tool Registry
vi.mock("../../tools/index.js", async () => {
  const actual = await vi.importActual<typeof import("../../tools/index.js")>("../../tools/index.js");
  return {
    ...actual,
    registry: {
      ...actual.registry,
      executeTool: vi.fn(),
    },
    createToolContext: vi.fn(() => ({ signal: undefined })),
  };
});

/**
 * A minimal Provider implementation for integration testing.
 * Uses runAgentLoop just like AnthropicProvider/OllamaProvider.
 */
class TestProvider implements Provider {
  constructor(private responses: Array<{ text: string, thought: string, toolCalls: PendingToolCall[] }>) {}

  async stream(
    messages: ProviderMessage[],
    _model: string,
    _system: string,
    onToken?: (token: string, isThinking: boolean) => void,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mirrors Provider interface ToolStatus
    onToolCall?: (name: string, input: Record<string, unknown>, result: string, status: any) => void,
    onToolConfirm?: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>,
    onAssistantTurn?: (thought: string, text: string) => void,
    signal?: AbortSignal
  ): Promise<StreamResult> {
    let turnIdx = 0;

    return runAgentLoop<ProviderMessage>(
      messages,
      async () => {
        const res = this.responses[turnIdx++];
        if (!res) throw new Error("TestProvider ran out of responses");
        
        if (onToken) {
          if (res.thought) onToken(res.thought, true);
          if (res.text) onToken(res.text, false);
        }
        
        return { ...res, state: undefined };
      },
      (msgs, text, thought, toolCalls) => {
        return [...msgs, { role: "assistant", content: text, thought, tool_calls: toolCalls }]; 
      },
      (msgs, results) => {
        return [...msgs, ...results.map(r => ({ role: "user" as const, content: r.content }))]; // Simplified
      },
      { onToken, onToolCall, onToolConfirm, onAssistantTurn, signal }
    ) as Promise<StreamResult>;
  }
}

describe("runAgentLoop — Layer 2 (Provider Contract)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("Event Ordering: fires onAssistantTurn before tools run", async () => {
    const provider = new TestProvider([
      {
        text: "I am going to run a tool.",
        thought: "Thinking...",
        toolCalls: [{ id: "1", name: "test_tool", input: {} }]
      },
      {
        text: "All done.",
        thought: "Finished",
        toolCalls: []
      }
    ]);

    vi.mocked(registry.executeTool).mockResolvedValue({ content: "tool output", isError: false });

    const events: string[] = [];
    const onAssistantTurn = (_thought: string, text: string) => {
      events.push(`assistant_turn: ${text}`);
    };
    const onToolCall = () => {
      events.push("tool_executed");
    };

    await provider.stream([], "test-model", "test-system", undefined, onToolCall, undefined, onAssistantTurn);

    expect(events).toEqual([
      "assistant_turn: I am going to run a tool.",
      "tool_executed"
    ]);
  });

  it("Batching: handles multiple tool calls in one turn", async () => {
    const provider = new TestProvider([
      {
        text: "Running two tools.",
        thought: "Double task",
        toolCalls: [
          { id: "1", name: "tool_a", input: {} },
          { id: "2", name: "tool_b", input: {} }
        ]
      },
      {
        text: "Both done.",
        thought: "End",
        toolCalls: []
      }
    ]);

    vi.mocked(registry.executeTool).mockResolvedValue({ content: "ok", isError: false });

    const toolNames: string[] = [];
    const onToolCall = (name: string) => {
      toolNames.push(name);
    };

    await provider.stream([], "model", "system", undefined, onToolCall);

    expect(toolNames).toEqual(["tool_a", "tool_b"]);
    expect(registry.executeTool).toHaveBeenCalledTimes(2);
  });
});
