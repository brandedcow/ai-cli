import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Message, StreamingMessage } from "../../ui/Message.js";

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

  it("shows '...' when no content and no thought", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "" })
    );
    expect(lastFrame()).toContain("...");
  });

  it("shows thought with cursor when thought present", () => {
    const { lastFrame } = render(
      React.createElement(StreamingMessage, { content: "", thought: "reasoning" })
    );
    expect(lastFrame()).toContain("reasoning");
    expect(lastFrame()).toContain("▊");
  });
});
