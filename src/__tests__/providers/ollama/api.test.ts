import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OllamaToolCall } from "../../../providers/ollama/api.js";
import { streamOllama } from "../../../providers/ollama/api.js";

vi.spyOn(process.stdout, "write").mockImplementation(() => true);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function encodeLines(objects: object[]): AsyncIterable<Uint8Array> {
  const encoder = new TextEncoder();
  const lines = objects.map((o) => JSON.stringify(o) + "\n");
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const line of lines) {
        yield encoder.encode(line);
      }
    },
  };
}

function mockFetch(chunks: object[], ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    text: async () => "error body",
    body: encodeLines(chunks),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("streamOllama", () => {
  let streamOllama: typeof import("../../../providers/ollama/api.js").streamOllama;

  beforeEach(async () => {
    vi.unstubAllGlobals();
    // Re-import to pick up fresh fetch stub each test
    ({ streamOllama } = await import("../../../providers/ollama/api.js"));
  });

  describe("text streaming", () => {
    it("accumulates text from content chunks", async () => {
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "hello " } },
        { message: { content: "world" } },
        { message: { content: "", tool_calls: [] } },
      ]));

      const { text } = await streamOllama(
        [{ role: "user", content: "hi" }],
        "test-model",
        "system",
        undefined,
        () => {}
      );
      expect(text).toBe("hello world");
    });

    it("calls onToken for content", async () => {
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "abc" } },
      ]));

      const tokens: string[] = [];
      await streamOllama([], "m", "s", undefined, (t, isThinking) => {
        if (!isThinking) tokens.push(t);
      });
      expect(tokens).toContain("abc");
    });

    it("calls onToken with isThinking=true for thinking chunks", async () => {
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "", thinking: "reasoning here" } },
      ]));

      const thinkingTokens: string[] = [];
      await streamOllama([], "m", "s", undefined, (t, isThinking) => {
        if (isThinking) thinkingTokens.push(t);
      });
      expect(thinkingTokens).toContain("reasoning here");
    });

    it("separates thinking from content", async () => {
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "answer", thinking: "thought" } },
      ]));

      const { text, thinking } = await streamOllama([], "m", "s", undefined, () => {});
      expect(text).toBe("answer");
      expect(thinking).toBe("thought");
    });

    it("writes to stdout when no onToken provided", async () => {
      const writeSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "hi" } },
      ]));

      await streamOllama([], "m", "s");
      expect(writeSpy).toHaveBeenCalledWith("hi");
    });
  });

  describe("tool calls", () => {
    it("extracts tool calls from response", async () => {
      const toolCall: OllamaToolCall = {
        id: "tc1",
        type: "function",
        function: { name: "shell_exec", arguments: { command: "ls" } },
      };
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "", tool_calls: [toolCall] } },
      ]));

      const { toolCalls } = await streamOllama([], "m", "s", undefined, () => {});
      expect(toolCalls).toHaveLength(1);
      expect(toolCalls[0].function.name).toBe("shell_exec");
    });

    it("returns empty toolCalls when none present", async () => {
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "hello" } },
      ]));

      const { toolCalls } = await streamOllama([], "m", "s", undefined, () => {});
      expect(toolCalls).toHaveLength(0);
    });

    it("accumulates multiple tool calls across chunks", async () => {
      const tc = (id: string): OllamaToolCall => ({
        id,
        type: "function",
        function: { name: "shell_exec", arguments: {} },
      });
      vi.stubGlobal("fetch", mockFetch([
        { message: { content: "", tool_calls: [tc("1")] } },
        { message: { content: "", tool_calls: [tc("2")] } },
      ]));

      const { toolCalls } = await streamOllama([], "m", "s", undefined, () => {});
      expect(toolCalls).toHaveLength(2);
    });
  });

  describe("error handling", () => {
    it("throws on non-ok HTTP response", async () => {
      vi.stubGlobal("fetch", mockFetch([], false, 500));
      await expect(streamOllama([], "m", "s", undefined, () => {}))
        .rejects.toThrow("Ollama error 500");
    });

    it("throws when response body is null", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        body: null,
      }));
      await expect(streamOllama([], "m", "s", undefined, () => {}))
        .rejects.toThrow("No response body from Ollama");
    });
  });
});
