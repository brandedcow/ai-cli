import React from "react";
import { Box, Text } from "ink";
import type { FileEntry } from "../../utils/files.js";

interface FileMenuProps {
  files: FileEntry[];
  selectedIndex: number;
}

const MAX_VISIBLE = 8;

export function FileMenu({ files, selectedIndex }: FileMenuProps) {
  if (files.length === 0) return null;

  const windowStart = Math.max(
    0,
    Math.min(selectedIndex - MAX_VISIBLE + 1, files.length - MAX_VISIBLE),
  );
  const visible = files.slice(windowStart, windowStart + MAX_VISIBLE);
  const remaining = files.length - (windowStart + visible.length);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="cyan" paddingX={1}>
      {visible.map((file, i) => {
        const actualIndex = windowStart + i;
        const isSelected = actualIndex === selectedIndex;
        const dir = file.relativePath.includes("/")
          ? file.relativePath.slice(0, file.relativePath.lastIndexOf("/") + 1)
          : "";
        return (
          <Box key={file.relativePath}>
            <Text color="cyan" bold={isSelected}>
              {isSelected ? "› " : "  "}
            </Text>
            <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>
              {"@" + file.name}
            </Text>
            {dir ? <Text color="gray">{" " + dir}</Text> : null}
          </Box>
        );
      })}
      {remaining > 0 && <Text dimColor>{`  ${remaining} more...`}</Text>}
    </Box>
  );
}
