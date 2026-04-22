import React from "react";
import { Box, Text, useInput } from "ink";
import { readFileSync } from "fs";
import { diffLines } from "diff";
import type { ToolConfirmAction } from "../../core/chat.js";
import { usePicker, PICKER_OPTIONS } from "../hooks/usePicker.js";
import { PickerUI } from "./PickerUI.js";

interface FileWriteConfirmBarProps {
  path: string;
  content: string;
  onConfirm: (result: ToolConfirmAction) => void;
}

type DiffLine = {
  text: string;
  kind: "added" | "removed" | "unchanged";
};

function buildDiffLines(
  path: string,
  newContent: string,
): { lines: DiffLine[]; isNew: boolean } {
  let oldContent: string | null = null;
  try {
    oldContent = readFileSync(path, "utf8");
  } catch {
    // File doesn't exist — treat as new
  }

  if (oldContent === null) {
    const lines = newContent
      .split("\n")
      .map((text) => ({ text, kind: "added" as const }));
    return { lines, isNew: true };
  }

  const changes = diffLines(oldContent, newContent);
  const lines: DiffLine[] = [];
  for (const change of changes) {
    const texts = (
      change.value.endsWith("\n") ? change.value.slice(0, -1) : change.value
    ).split("\n");
    const kind: DiffLine["kind"] = change.added
      ? "added"
      : change.removed
        ? "removed"
        : "unchanged";
    for (const text of texts) {
      lines.push({ text, kind });
    }
  }
  return { lines, isNew: false };
}

export function FileWriteConfirmBar({
  path,
  content,
  onConfirm,
}: FileWriteConfirmBarProps) {
  const { lines, isNew } = React.useMemo(
    () => buildDiffLines(path, content),
    [path, content],
  );

  const picker = usePicker(onConfirm);

  useInput((char, key) => {
    picker.handleInput(char, key);
  });

  const lineCount = `  ${lines.length} line${lines.length !== 1 ? "s" : ""}`;

  return (
    <Box
      flexDirection="column"
      borderStyle="single"
      borderColor="yellow"
      marginBottom={1}
    >
      {/* Header */}
      <Box paddingX={1}>
        <Text color="yellow" bold>
          {"⚠ file_manager write  "}
        </Text>
        <Text color="cyan" bold>
          {path}
        </Text>
        <Text color={isNew ? "green" : "magenta"} bold>
          {isNew ? "  [NEW FILE]" : "  [OVERWRITE]"}
        </Text>
      </Box>

      <Box
        borderStyle="single"
        borderColor="gray"
        flexDirection="column"
        paddingX={1}
      >
        {lines.map((line, i) => {
          if (line.kind === "added") {
            return (
              <Text key={i} color="green">
                {"+ " + line.text}
              </Text>
            );
          } else if (line.kind === "removed") {
            return (
              <Text key={i} color="red">
                {"- " + line.text}
              </Text>
            );
          } else {
            return (
              <Text key={i} dimColor>
                {"  " + line.text}
              </Text>
            );
          }
        })}
      </Box>

      {/* Footer */}
      <Box paddingX={1} flexDirection="column" justifyContent="space-between">
        <Text dimColor>{lineCount}</Text>
        <PickerUI
          options={PICKER_OPTIONS}
          selectedIndex={picker.selectedIndex}
          text={picker.text}
          noteMode={picker.noteMode}
        />
      </Box>
    </Box>
  );
}
