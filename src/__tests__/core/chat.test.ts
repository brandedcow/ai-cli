import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ToolStatus } from "../../tools/index.js";
import type { ToolConfirmAction } from "../../core/chat.js";

// ---------------------------------------------------------------------------
// Mock the Anthropic client module before importing chat
// ---------------------------------------------------------------------------

function makeStream(events: object[]) {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const e of events) yield e;
    },
  };
}

const mockStream = vi.fn();

vi.mock("../../core/client.js", () => ({
  getClient: vi.fn(() => ({
    messages: {
      stream: mockStream,
    },
  })),
}));

const mockStreamOllama = vi.fn();
vi.mock("../../providers/ollama/api.js", () => ({
  streamOllama: mockStreamOllama,
  DEFAULT_OLLAMA_MODEL: "gemma4:26b",
}));

const mockExecuteTool = vi.fn();
vi.mock("../../tools/index.js", () => ({
  TOOLS: [],
  executeTool: mockExecuteTool,
  toOllamaTools: vi.fn().mockReturnValue([]),
  getToolsSummary: vi.fn().mockReturnValue(""),
}));

// Suppress process.stdout.write in tests
const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

const { streamResponse, streamInterview, runAsk } = await import("../../core/chat.js");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal stream: one text block, stop_reason = "end_turn" */
function textStream(text: string) {
  return makeStream([
    { type: "content_block_start", index: 0, content_block: { type: "text" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "message_delta", delta: { stop_reason: "end_turn" } },
  ]);
}

/** Stream that requests one tool call, then a follow-up text stream */
function toolStream(toolName: string, inputJson: string) {
  return makeStream([
    {
      type: "content_block_start",
      index: 0,
      content_block: { type: "tool_use", id: "tool_1", name: toolName },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: { type: "input_json_delta", partial_json: inputJson },
    },
    { type: "message_delta", delta: { stop_reason: "tool_use" } },
  ]);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("streamResponse — Anthropic provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: tool executes successfully. Tests for unknown/error tools override below.
    mockExecuteTool.mockReturnValue({ ok: true, result: "output" });
  });

  describe("plain text (no tools)", () => {
    it("returns text from stream", async () => {
      mockStream.mockReturnValue(textStream("hello world"));
      const { text } = await streamResponse(
        [{ role: "user", content: "hi" }],
        "claude-test",
        "test system",
        "anthropic",
        () => {}
      );
      expect(text).toBe("hello world");
    });
  });

  describe("onToolConfirm flow", () => {
    it("calls onToolCall with status:success when approved", async () => {
      mockStream
        .mockReturnValueOnce(toolStream("shell_exec", '{"command":"echo hi"}'))
        .mockReturnValueOnce(textStream("done"));

      const calls: Array<{ name: string; status: ToolStatus }> = [];
      await streamResponse(
        [{ role: "user", content: "run echo" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        (name, _input, _result, status) => calls.push({ name, status }),
        async (): Promise<ToolConfirmAction> => ({ action: "allow" })  // approve
      );

      expect(calls).toHaveLength(1);
      expect(calls[0].status).toBe("success");
      expect(calls[0].name).toBe("shell_exec");
    });

    it("calls onToolCall with status:denied when discussed", async () => {
      mockStream
        .mockReturnValueOnce(toolStream("shell_exec", '{"command":"rm -rf /"}'))
        .mockReturnValueOnce(textStream("ok"));

      const calls: Array<{ status: ToolStatus; result: string }> = [];
      await streamResponse(
        [{ role: "user", content: "delete everything" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        (_name, _input, result, status) => calls.push({ status, result }),
        async (): Promise<ToolConfirmAction> => ({ action: "discuss" })
      );

      expect(calls[0].status).toBe("denied");
      expect(calls[0].result).toBe("[tool execution paused — user wants to discuss]");
    });

    it("does not execute tool when discuss is chosen", async () => {
      mockStream.mockReturnValueOnce(toolStream("shell_exec", '{"command":"echo x"}'));

      await streamResponse(
        [{ role: "user", content: "run" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        undefined,
        async (): Promise<ToolConfirmAction> => ({ action: "discuss" })
      );

      // discuss: stream may be called again for LLM to respond, but tool not executed
      expect(mockExecuteTool).not.toHaveBeenCalled();
    });

    it("sends is_error:false to model when approved", async () => {
      mockStream
        .mockReturnValueOnce(toolStream("shell_exec", '{"command":"echo x"}'))
        .mockReturnValueOnce(textStream("ok"));

      await streamResponse(
        [{ role: "user", content: "run" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        undefined,
        async (): Promise<ToolConfirmAction> => ({ action: "allow" })
      );

      const secondCallMessages = mockStream.mock.calls[1][0].messages as Array<{
        role: string;
        content: unknown;
      }>;
      const toolResultMsg = secondCallMessages.findLast((m) => m.role === "user");
      const toolResult = (toolResultMsg?.content as Array<{ is_error?: boolean }>)?.[0];
      expect(toolResult?.is_error).toBe(false);
    });

    it("calls onToolCall with status:error for unknown tool", async () => {
      mockExecuteTool.mockReturnValue({ ok: false, result: "Unknown tool: nonexistent_tool" });
      mockStream
        .mockReturnValueOnce(toolStream("nonexistent_tool", "{}"))
        .mockReturnValueOnce(textStream("ok"));

      const calls: Array<{ status: ToolStatus }> = [];
      await streamResponse(
        [{ role: "user", content: "use bad tool" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        (_name, _input, _result, status) => calls.push({ status }),
        async (): Promise<ToolConfirmAction> => ({ action: "allow" })
      );

      expect(calls[0].status).toBe("error");
    });

    it("sends is_error:true to model when tool errors", async () => {
      mockExecuteTool.mockReturnValue({ ok: false, result: "Unknown tool: nonexistent_tool" });
      mockStream
        .mockReturnValueOnce(toolStream("nonexistent_tool", "{}"))
        .mockReturnValueOnce(textStream("ok"));

      await streamResponse(
        [{ role: "user", content: "bad" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        undefined,
        async (): Promise<ToolConfirmAction> => ({ action: "allow" })
      );

      const secondCallMessages = mockStream.mock.calls[1][0].messages as Array<{
        role: string;
        content: unknown;
      }>;
      const toolResultMsg = secondCallMessages.findLast((m) => m.role === "user");
      const toolResult = (toolResultMsg?.content as Array<{ is_error?: boolean }>)?.[0];
      expect(toolResult?.is_error).toBe(true);
    });
  });

  describe("discuss loop — context injection and loop guard", () => {
    it("injects discuss message into context at the correct position", async () => {
      // Call 1: LLM proposes tool → user discusses
      // Call 2: LLM acknowledges tool results (text) → discussMsg injected
      // Call 3: LLM receives full context including discuss message
      mockStream
        .mockReturnValueOnce(toolStream("shell_exec", '{"command":"whoami"}'))
        .mockReturnValueOnce(textStream("I see you want to discuss that."))
        .mockReturnValueOnce(textStream("Understood, proceeding differently."));

      await streamResponse(
        [{ role: "user", content: "run command" }],
        "claude-test",
        "system",
        "anthropic",
        () => {},
        undefined,
        async (): Promise<ToolConfirmAction> => ({ action: "discuss" })
      );

      expect(mockStream).toHaveBeenCalledTimes(3);

      const thirdCallMessages = mockStream.mock.calls[2][0].messages as Array<{
        role: string;
        content: unknown;
      }>;

      // [0] original user prompt
      expect(thirdCallMessages[0]).toMatchObject({ role: "user", content: "run command" });
      // [1] assistant tool_use proposal
      expect(thirdCallMessages[1].role).toBe("assistant");
      expect(
        (thirdCallMessages[1].content as Array<{ type: string }>).some((b) => b.type === "tool_use")
      ).toBe(true);
      // [2] user tool_result (paused)
      expect(thirdCallMessages[2].role).toBe("user");
      expect(
        (thirdCallMessages[2].content as Array<{ type: string }>).some((b) => b.type === "tool_result")
      ).toBe(true);
      // [3] discuss injection as fresh user turn
      const discussEntry = thirdCallMessages[3];
      expect(discussEntry.role).toBe("user");
      expect(discussEntry.content as string).toContain("discuss");
      expect(discussEntry.content as string).toContain("shell_exec");
    });

    it("terminates after MAX_LOOP_ITERATIONS when LLM keeps re-proposing a discussed tool", async () => {
      // Alternate: odd calls return tool_use, even calls return text
      // With onToolConfirm always returning "discuss", this would loop forever without the guard
      let callCount = 0;
      mockStream.mockImplementation(() => {
        callCount++;
        return callCount % 2 === 1
          ? toolStream("shell_exec", '{"command":"evil"}')
          : textStream("ok");
      });

      await expect(
        streamResponse(
          [{ role: "user", content: "run" }],
          "claude-test",
          "system",
          "anthropic",
          () => {},
          undefined,
          async (): Promise<ToolConfirmAction> => ({ action: "discuss" })
        )
      ).resolves.toBeDefined();

      // Loop guard must have fired — capped at MAX_LOOP_ITERATIONS (50) calls
      expect(mockStream.mock.calls.length).toBeLessThanOrEqual(50);
      expect(mockStream.mock.calls.length).toBeGreaterThan(1);
    });
  });

  describe("thinking blocks", () => {
    function thinkingStream(thought: string, text: string) {
      return makeStream([
        { type: "content_block_start", index: 0, content_block: { type: "thinking", signature: "sig" } },
        { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: thought } },
        { type: "content_block_start", index: 1, content_block: { type: "text" } },
        { type: "content_block_delta", index: 1, delta: { type: "text_delta", text } },
        { type: "message_delta", delta: { stop_reason: "end_turn" } },
      ]);
    }

    it("returns thinking text in thought field", async () => {
      mockStream.mockReturnValue(thinkingStream("my thought", "my answer"));
      const { thought } = await streamResponse(
        [{ role: "user", content: "think" }],
        "claude-test",
        "system",
        "anthropic",
        () => {}
      );
      expect(thought).toBe("my thought");
    });

    it("fires onToken with isThinking=true for thinking delta", async () => {
      mockStream.mockReturnValue(thinkingStream("deep thought", "answer"));
      const tokens: Array<{ token: string; isThinking: boolean }> = [];
      await streamResponse(
        [{ role: "user", content: "think" }],
        "claude-test",
        "system",
        "anthropic",
        (token, isThinking) => tokens.push({ token, isThinking })
      );
      const thinkingTokens = tokens.filter((t) => t.isThinking);
      expect(thinkingTokens.length).toBeGreaterThan(0);
      expect(thinkingTokens[0].token).toBe("deep thought");
    });

    it("writes text to stdout when onToken is not provided", async () => {
      mockStream.mockReturnValue(thinkingStream("thought", "written text"));
      stdoutSpy.mockClear();
      await streamResponse(
        [{ role: "user", content: "hi" }],
        "claude-test",
        "system",
        "anthropic"
      );
      const writtenArgs = stdoutSpy.mock.calls.map((c) => c[0]).join("");
      expect(writtenArgs).toContain("written text");
    });
  });
});

// ---------------------------------------------------------------------------
// Ollama provider
// ---------------------------------------------------------------------------

describe("streamResponse — Ollama provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStreamOllama.mockResolvedValue({ text: "", thinking: "", toolCalls: [] });
    mockExecuteTool.mockReturnValue({ ok: true, result: "tool output" });
  });

  it("routes to streamOllama when provider is 'ollama'", async () => {
    mockStreamOllama.mockResolvedValue({ text: "hello", thinking: "", toolCalls: [] });
    const { text } = await streamResponse(
      [{ role: "user", content: "hi" }],
      "gemma4:26b",
      "system",
      "ollama"
    );
    expect(mockStreamOllama).toHaveBeenCalledTimes(1);
    expect(text).toBe("hello");
  });

  it("loops until no tool calls returned", async () => {
    const tc = { id: "tc1", function: { name: "shell_exec", arguments: { command: "echo hi" } } };
    mockStreamOllama
      .mockResolvedValueOnce({ text: "part1", thinking: "", toolCalls: [tc] })
      .mockResolvedValueOnce({ text: "part2", thinking: "", toolCalls: [] });

    const { text } = await streamResponse(
      [{ role: "user", content: "do it" }],
      "gemma4:26b",
      "system",
      "ollama",
      undefined,
      undefined,
      async (): Promise<ToolConfirmAction> => ({ action: "allow" })
    );

    expect(mockStreamOllama).toHaveBeenCalledTimes(2);
    expect(text).toBe("part1part2");
  });

  it("executes tool and appends result to messages", async () => {
    const tc = { id: "tc1", function: { name: "shell_exec", arguments: { command: "echo hi" } } };
    mockStreamOllama
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [tc] })
      .mockResolvedValueOnce({ text: "done", thinking: "", toolCalls: [] });

    await streamResponse(
      [{ role: "user", content: "run" }],
      "gemma4:26b",
      "system",
      "ollama",
      undefined,
      undefined,
      async (): Promise<ToolConfirmAction> => ({ action: "allow" })
    );

    expect(mockExecuteTool).toHaveBeenCalledWith("shell_exec", { command: "echo hi" });
    const secondCallMessages = mockStreamOllama.mock.calls[1][0] as Array<{ role: string }>;
    expect(secondCallMessages.some((m) => m.role === "tool")).toBe(true);
  });

  it("calls onToolConfirm before executeTool", async () => {
    const tc = { id: "tc1", function: { name: "shell_exec", arguments: { command: "x" } } };
    mockStreamOllama
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [tc] })
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [] });

    const confirmOrder: string[] = [];
    const onToolConfirm = vi.fn(async (): Promise<ToolConfirmAction> => { confirmOrder.push("confirm"); return { action: "allow" }; });
    mockExecuteTool.mockImplementation(() => { confirmOrder.push("execute"); return { ok: true, result: "out" }; });

    await streamResponse(
      [{ role: "user", content: "go" }],
      "gemma4:26b",
      "system",
      "ollama",
      undefined,
      undefined,
      onToolConfirm
    );

    expect(confirmOrder).toEqual(["confirm", "execute"]);
  });

  it("skips executeTool when discuss is chosen", async () => {
    const tc = { id: "tc1", function: { name: "shell_exec", arguments: { command: "rm -rf /" } } };
    mockStreamOllama
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [tc] })
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [] });

    const calls: Array<{ status: ToolStatus }> = [];
    await streamResponse(
      [{ role: "user", content: "delete" }],
      "gemma4:26b",
      "system",
      "ollama",
      undefined,
      (_name, _input, _result, status) => calls.push({ status }),
      async (): Promise<ToolConfirmAction> => ({ action: "discuss" })
    );

    expect(mockExecuteTool).not.toHaveBeenCalled();
    expect(calls[0].status).toBe("denied");
  });
});

// ---------------------------------------------------------------------------
// runAsk
// ---------------------------------------------------------------------------

describe("runAsk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStreamOllama.mockResolvedValue({ text: "response", thinking: "", toolCalls: [] });
    stdoutSpy.mockClear();
  });

  it("writes 'AI: ' prefix to stdout", async () => {
    await runAsk("hello", {});
    const firstWrite = stdoutSpy.mock.calls[0]?.[0];
    expect(firstWrite).toBe("AI: ");
  });

  it("uses ollama provider by default", async () => {
    await runAsk("hello", {});
    expect(mockStreamOllama).toHaveBeenCalled();
    expect(mockStream).not.toHaveBeenCalled();
  });

  it("uses custom model when provided", async () => {
    await runAsk("hello", { model: "llama3", provider: "ollama" });
    expect(mockStreamOllama).toHaveBeenCalledWith(
      expect.anything(),
      "llama3",
      expect.anything(),
      expect.anything(),
      undefined
    );
  });

  it("writes tool result with icon and name to stdout on tool call", async () => {
    const tc = { id: "tc1", function: { name: "shell_exec", arguments: { command: "echo hi" } } };
    mockStreamOllama
      .mockResolvedValueOnce({ text: "", thinking: "", toolCalls: [tc] })
      .mockResolvedValueOnce({ text: "done", thinking: "", toolCalls: [] });
    mockExecuteTool.mockReturnValue({ ok: true, result: "hi" });

    await runAsk("run it", {});

    const written = stdoutSpy.mock.calls.map((c) => c[0]).join("");
    expect(written).toContain("🟢");
    expect(written).toContain("shell_exec");
  });
});

describe("streamInterview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExecuteTool.mockReturnValue({ ok: true, result: "output" });
  });

  it("passes system prompt verbatim to provider without buildSystemPrompt transform", async () => {
    mockStream.mockReturnValue(textStream("What role should this persona play?"));

    const interviewPrompt = "You are a persona designer. Ask questions.";
    const { text } = await streamInterview(
      [{ role: "user", content: "hi" }],
      "claude-test",
      interviewPrompt,
      "anthropic",
      () => {},
    );

    expect(text).toBe("What role should this persona play?");
    // Verify the stream was called with the prompt verbatim (no tools summary appended).
    // The Anthropic provider wraps the system string in a cache-control text block.
    const callArgs = mockStream.mock.calls[0];
    const systemArg = callArgs[0].system;
    const systemText = Array.isArray(systemArg) ? systemArg[0].text : systemArg;
    expect(systemText).toBe(interviewPrompt);
  });

  it("passes no tools to the provider (undefined onToolConfirm)", async () => {
    mockStream.mockReturnValue(textStream("Interview response"));

    await streamInterview(
      [{ role: "user", content: "answer" }],
      "claude-test",
      "interview system prompt",
      "anthropic",
    );

    // Tools array should be empty/absent since onToolConfirm is undefined
    const callArgs = mockStream.mock.calls[0];
    const tools = callArgs[0].tools;
    expect(!tools || tools.length === 0).toBe(true);
  });
});

