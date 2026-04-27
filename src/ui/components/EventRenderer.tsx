import React from "react";
import { Box, Text } from "ink";
import { Message } from "./Message.js";
import { ToolCall } from "./ToolCall.js";
import { ConfirmationItem } from "./ConfirmationItem.js";
import type { AppEvent } from "../../types/events.js";

export function EventRenderer({ event }: { event: AppEvent }) {
  switch (event.type) {
    case "user":
      return <Message message={{ role: "user", content: event.text }} />;

    case "thinking":
      return (
        <Box borderStyle="round" borderColor="gray" paddingX={1} marginBottom={1} flexDirection="column">
          <Text dimColor bold>Thinking</Text>
          <Text dimColor italic>{event.text}</Text>
        </Box>
      );

    case "assistant":
      return <Message message={{ role: "assistant", content: event.text }} />;

    case "tool_call":
      return (
        <ToolCall
          record={{ name: event.name, input: event.input, result: event.result, status: event.status }}
        />
      );

    case "confirmation":
      return (
        <ConfirmationItem
          record={{ name: event.name, input: event.input, action: event.action, text: event.text }}
        />
      );

    case "context_trim":
      return (
        <Box marginBottom={1}>
          <Text dimColor>─── context trimmed to last {event.keepLast} messages ───</Text>
        </Box>
      );

    case "plan_saved":
      return (
        <Box marginBottom={1}>
          <Text dimColor italic>Plan saved → {event.path}</Text>
        </Box>
      );
  }
}
