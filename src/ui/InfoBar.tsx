import React from "react";
import { Box, Text } from "ink";

interface InfoBarProps {
  model: string;
  provider: string;
}

export function InfoBar({ model, provider }: InfoBarProps) {
  return (
    <Box borderStyle="single" borderColor="gray" paddingX={1} marginBottom={1}>
      <Text bold color="cyan">ai-cli</Text>
      <Text color="gray"> │ </Text>
      <Text color="white">{model}</Text>
      <Text color="gray"> │ </Text>
      <Text color={provider === "ollama" ? "yellow" : "green"}>{provider}</Text>
    </Box>
  );
}
