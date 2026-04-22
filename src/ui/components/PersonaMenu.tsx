import React from "react";
import { Box, Text } from "ink";
import type { PersonaMenuItem } from "../hooks/usePersonaMenu.js";

interface PersonaMenuProps {
  items: PersonaMenuItem[];
  selectedIndex: number;
}

const MAX_VISIBLE = 8;

export function PersonaMenu({ items, selectedIndex }: PersonaMenuProps) {
  if (items.length === 0) return null;

  const clamped = Math.min(selectedIndex, items.length - 1);
  const windowStart = Math.max(
    0,
    Math.min(clamped - MAX_VISIBLE + 1, items.length - MAX_VISIBLE)
  );
  const visible = items.slice(windowStart, windowStart + MAX_VISIBLE);
  const remaining = items.length - (windowStart + visible.length);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="magenta" paddingX={1}>
      {visible.map((item, i) => {
        const actualIndex = windowStart + i;
        const isSelected = actualIndex === clamped;
        return (
          <Box key={item.name}>
            <Text color="magenta" bold={isSelected}>
              {isSelected ? "› " : "  "}
            </Text>
            <Text bold={isSelected} color={isSelected ? "magenta" : "white"}>
              {item.name}
            </Text>
            {item.description && (
              <Text color="gray">{" — " + item.description}</Text>
            )}
          </Box>
        );
      })}
      {remaining > 0 && <Text dimColor>{`  ${remaining} more...`}</Text>}
    </Box>
  );
}
