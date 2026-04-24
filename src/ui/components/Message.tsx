import React, { useState, useEffect } from "react";
import { Box, Text } from "ink";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function useSpinner() {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(
      () => setFrame((f) => (f + 1) % SPINNER_FRAMES.length),
      80,
    );
    return () => clearInterval(id);
  }, []);
  return SPINNER_FRAMES[frame];
}

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  thought?: string;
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
      {message.thought && (
        <Box
          borderStyle="round"
          borderColor="gray"
          paddingX={1}
          marginBottom={1}
        >
          <Text dimColor italic>
            {message.thought}
          </Text>
        </Box>
      )}
      {isUser ? (
        <Text color="whiteBright" backgroundColor="grey">
          {message.content}
        </Text>
      ) : (
        <Text>{message.content}</Text>
      )}
    </Box>
  );
}

function Loading() {
  const spinner = useSpinner();
  return <Text color="cyan">{spinner} thinking…</Text>;
}

interface StreamingMessageProps {
  content: string;
  thought?: string;
}

export function StreamingMessage({ content, thought }: StreamingMessageProps) {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color="green">
        AI
      </Text>
      {thought && (
        <Box
          borderStyle="round"
          borderColor="gray"
          paddingX={1}
          marginBottom={1}
        >
          <Text dimColor italic>
            {thought}
            <Text color="cyan">▊</Text>
          </Text>
        </Box>
      )}
      {content ? (
        <Text>
          {content}
          {!thought && <Text color="cyan">▊</Text>}
        </Text>
      ) : (
        !thought && <Loading />
      )}
    </Box>
  );
}
