import React from "react";
import { Box, Text } from "ink";

interface MenuPickerProps<T> {
  items: T[];
  selectedIndex: number;
  renderItem: (item: T, isSelected: boolean) => React.ReactNode;
  maxVisible?: number;
  borderColor?: string;
}

export function MenuPicker<T>({
  items,
  selectedIndex,
  renderItem,
  maxVisible = 8,
  borderColor = "cyan",
}: MenuPickerProps<T>) {
  if (items.length === 0) return null;

  const windowStart = Math.max(
    0,
    Math.min(selectedIndex - maxVisible + 1, items.length - maxVisible),
  );
  const visible = items.slice(windowStart, windowStart + maxVisible);
  const remaining = items.length - (windowStart + visible.length);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor={borderColor} paddingX={1}>
      {visible.map((item, i) => {
        const actualIndex = windowStart + i;
        const isSelected = actualIndex === selectedIndex;
        return <Box key={actualIndex}>{renderItem(item, isSelected)}</Box>;
      })}
      {remaining > 0 && <Text dimColor>{`  ${remaining} more...`}</Text>}
    </Box>
  );
}
