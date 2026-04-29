import { Box, Text } from "ink";
import type { PickerOption } from "../hooks/usePicker.js";

interface PickerUIProps {
  options: PickerOption[];
  selectedIndex: number;
}

export function PickerUI({ options, selectedIndex }: PickerUIProps) {
  return (
    <Box flexDirection="column">
      {options.map((opt, i) => {
        const isSelected = i === selectedIndex;
        return (
          <Box key={opt.action}>
            <Text color={isSelected ? opt.color : undefined} bold={isSelected}>
              {isSelected ? "❯ " : "  "}[{i + 1}] {opt.label}
            </Text>
          </Box>
        );
      })}
      <Box>
        <Text dimColor>{"  [esc] decline"}</Text>
      </Box>
    </Box>
  );
}
