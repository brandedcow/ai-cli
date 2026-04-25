import React from "react";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";

interface InputBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  isLoading: boolean;
  resetKey?: number;
}

export function InputBar({ value, onChange, onSubmit, isLoading, resetKey }: InputBarProps) {
  return (
    <Box borderStyle="single" borderColor="gray" paddingX={1}>
      <Text color="cyan" bold>{"› "}</Text>
      {isLoading ? (
        <Text dimColor>waiting...</Text>
      ) : (
        <TextInput
          key={resetKey}
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          placeholder="Type a message or '/' for commands"
        />
      )}
    </Box>
  );
}

