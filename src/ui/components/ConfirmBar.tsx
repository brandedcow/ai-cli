import { Box, Text, useInput } from "ink";
import type { ToolConfirmAction } from "../../core/chat.js";
import { usePicker, PICKER_OPTIONS } from "../hooks/usePicker.js";
import { PickerUI } from "./PickerUI.js";
import { getCommandLabel } from "./ToolCall.js";

interface ConfirmBarProps {
  name: string;
  input: Record<string, unknown>;
  onConfirm: (result: ToolConfirmAction) => void;
}

export function ConfirmBar({ name, input, onConfirm }: ConfirmBarProps) {
  const commandLabel = getCommandLabel(name, input);
  const picker = usePicker(onConfirm);

  useInput((char, key) => {
    picker.handleInput(char, key);
  });

  return (
    <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
      <Box>
        <Text color="yellow" bold>{"⚠ "}</Text>
        <Text color="cyan" bold>{commandLabel}</Text>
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
