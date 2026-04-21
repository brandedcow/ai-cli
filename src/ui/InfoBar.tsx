import React from "react";
import { Box, Text } from "ink";

interface InfoBarProps {
  model: string;
  provider: string;
  persona?: string;
}

export function InfoBar({ model, provider, persona }: InfoBarProps) {
  return (
    <Box borderStyle="single" borderColor="gray" paddingX={1} marginBottom={1}>
      <Text bold color="cyan">ai-cli</Text>
      <Text color="gray"> │ </Text>
      <Text color="white">{model}</Text>
      <Text color="gray"> │ </Text>
      <Text color={provider === "ollama" ? "yellow" : "green"}>{provider}</Text>
      {persona && (
        <>
          <Text color="gray"> │ </Text>
          <Text color="magenta">{persona}</Text>
        </>
      )}
    </Box>
  );
}

interface InterviewModeBarProps {
  name: string;
}

export function InterviewModeBar({ name }: InterviewModeBarProps) {
  return (
    <Box borderStyle="single" borderColor="magenta" paddingX={1} marginBottom={1}>
      <Text bold color="magenta">persona interview</Text>
      <Text color="gray"> │ </Text>
      <Text color="white">{name}</Text>
      <Text color="gray"> │ </Text>
      <Text dimColor>/cancel to abort</Text>
    </Box>
  );
}
