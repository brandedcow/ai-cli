import { Box, Text, useInput } from "ink";
import type { ToolConfirmAction } from "../chat.js";
import { usePicker, PICKER_OPTIONS } from "./hooks/usePicker.js";
import { PickerUI } from "./PickerUI.js";

interface ConfirmBarProps {
  name: string;
  input: Record<string, unknown>;
  onConfirm: (result: ToolConfirmAction) => void;
}

export function ConfirmBar({ name, input, onConfirm }: ConfirmBarProps) {
  const inputStr = JSON.stringify(input);
  const shortInput = inputStr.length > 80 ? inputStr.slice(0, 80) + "…" : inputStr;
  const picker = usePicker(onConfirm);

  useInput((char, key) => {
    picker.handleInput(char, key);
  });

  return (
    <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
      <Box>
        <Text color="yellow" bold>{"⚠ Run "}</Text>
        <Text color="cyan" bold>{name}</Text>
        <Text dimColor>{" " + shortInput}</Text>
      </Box>
      <PickerUI
        options={PICKER_OPTIONS}
        selectedIndex={picker.selectedIndex}
        text={picker.text}
        noteMode={picker.noteMode}
      />
    </Box>
  );
}
