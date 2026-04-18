import React from "react";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";

interface InputBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  isLoading: boolean;
  suppressTextInput?: boolean;
}

export function InputBar({ value, onChange, onSubmit, isLoading, suppressTextInput }: InputBarProps) {
  return (
    <Box borderStyle="single" borderColor="gray" paddingX={1}>
      <Text color="cyan" bold>{"› "}</Text>
      {isLoading ? (
        <Text dimColor>waiting...</Text>
      ) : suppressTextInput ? (
        <Text>{value}<Text color="cyan">█</Text></Text>
      ) : (
        <TextInput
          value={value}
          onChange={onChange}
          onSubmit={onSubmit}
          placeholder="Type a message or '/' for commands"
        />
      )}
    </Box>
  );
}
