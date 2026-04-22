import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Message, StreamingMessage } from "../../../ui/components/Message.js";

describe("Message", () => {
  it("labels user message 'You'", () => {
    const { lastFrame } = render(
      React.createElement(Message, { message: { role: "user", content: "hello there" } })
    );
    expect(lastFrame()).toContain("You");
    expect(lastFrame()).toContain("hello there");
  });

  it("labels assistant message 'AI'", () => {
    const { lastFrame } = render(
      React.createElement(Message, { message: { role: "assistant", content: "hi back" } })
    );
    expect(lastFrame()).toContain("AI");
    expect(lastFrame()).toContain("hi back");
  });

  it("renders thought block when present", () => {
    const { lastFrame } = render(
      React.createElement(Message, {
        message: { role: "assistant", content: "answer", thought: "thinking..." },
      })
    );
    expect(lastFrame()).toContain("thinking...");
    expect(lastFrame()).toContain("answer");
  });

  it("omits thought block when absent", () => {
    const { lastFrame } = render(
      React.createElement(Message, { message: { role: "assistant", content: "answer" } })
    );
    expect(lastFrame()).not.toContain("thinking");
  });
});

describe("StreamingMessage", () => {
  it("shows cursor when content present", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "partial" })
    );
    expect(lastFrame()).toContain("▊");
    expect(lastFrame()).toContain("partial");
  });

  it("shows spinner when no content and no thought", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "" })
    );
    expect(lastFrame()).toContain("thinking…");
  });

  it("shows thought with cursor when thought present", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "", thought: "reasoning" })
    );
    expect(lastFrame()).toContain("reasoning");
    expect(lastFrame()).toContain("▊");
  });

  it("hides spinner when thought is streaming (thought takes precedence)", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "", thought: "deep thought" })
    );
    expect(lastFrame()).not.toContain("thinking…");
  });

  it("shows content and hides spinner once tokens arrive", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "hello world" })
    );
    expect(lastFrame()).not.toContain("thinking…");
    expect(lastFrame()).toContain("hello world");
  });
});

describe("Loading spinner animation", () => {
  const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

  it("starts on a braille spinner frame", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "" })
    );
    const frame = lastFrame() ?? "";
    const hasFrame = FRAMES.some((f) => frame.includes(f));
    expect(hasFrame).toBe(true);
  });

  it("cleans up interval on unmount (no pending timer leak)", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      React.createElement(StreamingMessage, { content: "" })
    );
    unmount();
    // If interval were not cleared this would throw after test teardown
    expect(() => vi.runAllTimers()).not.toThrow();
    vi.useRealTimers();
  });
});
