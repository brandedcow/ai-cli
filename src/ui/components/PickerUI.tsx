import { Box, Text } from "ink";
import type { PickerOption } from "../hooks/usePicker.js";

interface PickerUIProps {
  options: PickerOption[];
  selectedIndex: number;
  text: string;
  noteMode: boolean;
}

export function PickerUI({ options, selectedIndex, text, noteMode }: PickerUIProps) {
  const selected = options[selectedIndex];
  const hasText = text.length > 0;

  return (
    <Box flexDirection="column">
      {options.map((opt, i) => {
        const isSelected = i === selectedIndex;
        return (
          <Box key={opt.action}>
            <Text color={isSelected ? opt.color : undefined} bold={isSelected}>
              {isSelected ? "❯ " : "  "}[{i + 1}] {opt.label}
            </Text>
            {isSelected && noteMode ? (
              <>
                <Text color={opt.color} bold>{", "}</Text>
                <Text>{text}</Text>
                <Text color="gray">{"█"}</Text>
              </>
            ) : null}
          </Box>
        );
      })}
      <Box>
        {noteMode ? (
          <Text dimColor>{"  [esc] back"}</Text>
        ) : selected.action === "allow" ? (
          hasText ? (
            <>
              <Text color={selected.color} bold>{"  Note: "}</Text>
              <Text>{text}</Text>
              <Text dimColor>{"  [esc] discuss"}</Text>
            </>
          ) : (
            <Text dimColor>{"  [esc] discuss  [tab] add note"}</Text>
          )
        ) : (
          <Text dimColor>{"  [esc] discuss"}</Text>
        )}
      </Box>
    </Box>
  );
}
