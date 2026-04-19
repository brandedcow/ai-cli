import { Box, Text } from "ink";
import type { PickerOption } from "./hooks/usePicker.js";

interface PickerUIProps {
  options: PickerOption[];
  selectedIndex: number;
  text: string;
  layout?: "vertical" | "horizontal";
}

export function PickerUI({ options, selectedIndex, text, layout = "vertical" }: PickerUIProps) {
  const selected = options[selectedIndex];
  const hasText = text.length > 0;

  if (layout === "horizontal") {
    return (
      <Box>
        {options.map((opt, i) => (
          <Text key={opt.action} color={i === selectedIndex ? opt.color : undefined} bold={i === selectedIndex}>
            {i === selectedIndex ? "❯ " : "  "}{opt.label}{"  "}
          </Text>
        ))}
        {hasText ? (
          <>
            <Text color={selected.color} bold>{selected.hint + ": "}</Text>
            <Text>{text}</Text>
            <Text color="gray">{"█  "}</Text>
          </>
        ) : null}
        <Text dimColor>{"↑↓ navigate  [enter] confirm  [esc] " + (hasText ? "clear" : "decline")}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      {options.map((opt, i) => (
        <Box key={opt.action}>
          <Text color={i === selectedIndex ? opt.color : undefined} bold={i === selectedIndex}>
            {i === selectedIndex ? "❯ " : "  "}{opt.label}
          </Text>
        </Box>
      ))}
      <Box>
        {hasText ? (
          <>
            <Text color={selected.color} bold>{"  " + selected.hint + ": "}</Text>
            <Text>{text}</Text>
            <Text color="gray">{"█"}</Text>
          </>
        ) : (
          <Text dimColor>{"  [type] add note"}</Text>
        )}
      </Box>
      <Text dimColor>{"  ↑↓ navigate  [enter] confirm  [esc] " + (hasText ? "clear" : "decline")}</Text>
    </Box>
  );
}
