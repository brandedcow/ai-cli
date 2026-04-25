import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ChatScrollRegion } from "../../../ui/components/ChatScrollRegion.js";
import type { AppEvent } from "../../../types/events.js";

// Mock EventRenderer and StreamingMessage to simplify output verification
vi.mock("../../../ui/components/EventRenderer.js", () => ({
  EventRenderer: ({ event }: { event: AppEvent }) => (
    <Box>
      <Text>{`Event: ${event.type} - ${"text" in event ? event.text : ""}`}</Text>
    </Box>
  ),
}));

vi.mock("../../../ui/components/Message.js", () => ({
  StreamingMessage: ({ content }: { content: string }) => (
    <Box>
      <Text>{`Streaming: ${content}`}</Text>
    </Box>
  ),
}));

import { Box, Text } from "ink";
import { vi } from "vitest";

describe("ChatScrollRegion", () => {
  const events: AppEvent[] = [
    { id: "1", type: "assistant", text: "Hello" },
    { id: "2", type: "user", text: "Hi" },
    { id: "3", type: "assistant", text: "How can I help?" },
  ];

  it("renders all events when committedCount matches events length", () => {
    const { lastFrame } = render(
      <ChatScrollRegion
        events={events}
        committedCount={3}
        streamingContent=""
        streamingThought=""
        isLoading={false}
      />
    );

    const frame = lastFrame();
    expect(frame).toContain("Event: assistant - Hello");
    expect(frame).toContain("Event: user - Hi");
    expect(frame).toContain("Event: assistant - How can I help?");
  });

  it("splits events into static and live based on committedCount", () => {
    // 2 events in history, 1 event live
    const { lastFrame } = render(
      <ChatScrollRegion
        events={events}
        committedCount={2}
        streamingContent=""
        streamingThought=""
        isLoading={false}
      />
    );

    const frame = lastFrame();
    expect(frame).toContain("Event: assistant - Hello");
    expect(frame).toContain("Event: user - Hi");
    expect(frame).toContain("Event: assistant - How can I help?");
  });

  it("shows streaming message when isLoading is true", () => {
    const { lastFrame } = render(
      <ChatScrollRegion
        events={events}
        committedCount={3}
        streamingContent="Thinking..."
        streamingThought=""
        isLoading={true}
      />
    );

    const frame = lastFrame();
    expect(frame).toContain("Streaming: Thinking...");
  });

  it("renders live events even when isLoading is true", () => {
    // Turn started: 3 events in history, 1 new user message (the 4th one)
    const turnEvents: AppEvent[] = [
      ...events,
      { id: "4", type: "user", text: "Wait, cancel that" }
    ];

    const { lastFrame } = render(
      <ChatScrollRegion
        events={turnEvents}
        committedCount={3}
        streamingContent="Typing..."
        streamingThought=""
        isLoading={true}
      />
    );

    const frame = lastFrame();
    expect(frame).toContain("Event: assistant - How can I help?"); // history
    expect(frame).toContain("Event: user - Wait, cancel that"); // live
    expect(frame).toContain("Streaming: Typing..."); // streaming
  });
});
