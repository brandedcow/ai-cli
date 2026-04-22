import React from "react";
import { Box, Text } from "ink";
import type { SlashCommand } from "../../core/commands.js";

interface SlashCommandMenuProps {
  commands: SlashCommand[];
  selectedIndex: number;
}

const MAX_VISIBLE = 8;

export function SlashCommandMenu({ commands, selectedIndex }: SlashCommandMenuProps) {
  if (commands.length === 0) return null;

  const windowStart = Math.max(
    0,
    Math.min(selectedIndex - MAX_VISIBLE + 1, commands.length - MAX_VISIBLE),
  );
  const visible = commands.slice(windowStart, windowStart + MAX_VISIBLE);
  const remaining = commands.length - (windowStart + visible.length);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="cyan" paddingX={1}>
      {visible.map((cmd, i) => {
        const actualIndex = windowStart + i;
        const isSelected = actualIndex === selectedIndex;
        return (
          <Box key={cmd.name}>
            <Text color="cyan" bold={isSelected}>
              {isSelected ? "› " : "  "}
            </Text>
            <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>
              {"/" + cmd.name}
            </Text>
            <Text color="gray">{" — " + cmd.description}</Text>
          </Box>
        );
      })}
      {remaining > 0 && <Text dimColor>{`  ${remaining} more...`}</Text>}
    </Box>
  );
}
