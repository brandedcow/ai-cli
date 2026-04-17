import React from "react";
import { Box, Text } from "ink";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

interface MessageProps {
  message: ChatMessage;
}

export function Message({ message }: MessageProps) {
  const isUser = message.role === "user";
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color={isUser ? "cyan" : "green"}>
        {isUser ? "You" : "AI"}
      </Text>
      <Text>{message.content}</Text>
    </Box>
  );
}

interface StreamingMessageProps {
  content: string;
}

export function StreamingMessage({ content }: StreamingMessageProps) {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color="green">AI</Text>
      {content ? (
        <Text>
          {content}
          <Text color="cyan">▊</Text>
        </Text>
      ) : (
        <Text dimColor>...</Text>
      )}
    </Box>
  );
}
