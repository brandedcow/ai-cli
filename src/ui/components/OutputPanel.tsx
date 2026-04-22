import React from "react";
import { Box, Text, useInput } from "ink";

interface OutputPanelProps {
  title: string;
  content: string;
  onClose: () => void;
}

export function OutputPanel({ title, content, onClose }: OutputPanelProps) {
  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "o")) {
      onClose();
    }
  });

  const lines = content.split("\n");

  return (
    <Box flexDirection="column" borderStyle="double" borderColor="cyan" paddingX={1}>
      <Box justifyContent="space-between">
        <Text bold color="cyan">{title}</Text>
        <Text dimColor>ESC or Ctrl+O to close</Text>
      </Box>
      <Box flexDirection="column" marginTop={1}>
        {lines.map((line, i) => (
          <Text key={i} color="greenBright">{line || " "}</Text>
        ))}
      </Box>
    </Box>
  );
}
