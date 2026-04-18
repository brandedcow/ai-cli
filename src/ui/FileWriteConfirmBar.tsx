import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { readFileSync } from "fs";
import { diffLines } from "diff";
import type { ToolConfirmAction } from "../chat.js";

interface FileWriteConfirmBarProps {
  path: string;
  content: string;
  onConfirm: (result: ToolConfirmAction) => void;
}

type Action = "allow" | "discuss" | "decline";
type Mode = "menu" | "input";

const OPTIONS: { label: string; action: Action; color: string; hint: string }[] = [
  { label: "Allow",   action: "allow",   color: "green", hint: "Add note (optional)" },
  { label: "Discuss", action: "discuss",  color: "blue",  hint: "Message" },
  { label: "Decline", action: "decline",  color: "red",   hint: "Add note (optional)" },
];

type DiffLine = {
  text: string;
  kind: "added" | "removed" | "unchanged";
};

function buildDiffLines(path: string, newContent: string): { lines: DiffLine[]; isNew: boolean } {
  let oldContent: string | null = null;
  try {
    oldContent = readFileSync(path, "utf8");
  } catch {
    // File doesn't exist — treat as new
  }

  if (oldContent === null) {
    const lines = newContent.split("\n").map((text) => ({ text, kind: "added" as const }));
    return { lines, isNew: true };
  }

  const changes = diffLines(oldContent, newContent);
  const lines: DiffLine[] = [];
  for (const change of changes) {
    const texts = (change.value.endsWith("\n")
      ? change.value.slice(0, -1)
      : change.value
    ).split("\n");
    const kind: DiffLine["kind"] = change.added ? "added" : change.removed ? "removed" : "unchanged";
    for (const text of texts) {
      lines.push({ text, kind });
    }
  }
  return { lines, isNew: false };
}

const VIEWPORT = 15;

export function FileWriteConfirmBar({ path, content, onConfirm }: FileWriteConfirmBarProps) {
  const { lines, isNew } = React.useMemo(
    () => buildDiffLines(path, content),
    [path, content]
  );

  const maxOffset = Math.max(0, lines.length - VIEWPORT);
  const [offset, setOffset] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("menu");
  const [text, setText] = useState("");

  useInput((char, key) => {
    if (mode === "menu") {
      if (char === "k") {
        setOffset((o) => Math.max(0, o - 1));
      } else if (char === "j") {
        setOffset((o) => Math.min(maxOffset, o + 1));
      } else if (key.upArrow) {
        setSelectedIndex((i) => (i - 1 + OPTIONS.length) % OPTIONS.length);
      } else if (key.downArrow) {
        setSelectedIndex((i) => (i + 1) % OPTIONS.length);
      } else if (key.return) {
        onConfirm({ action: OPTIONS[selectedIndex].action });
      } else if (key.escape) {
        onConfirm({ action: "decline" });
      } else if (char && !key.ctrl && !key.meta) {
        setText(char);
        setMode("input");
      }
    } else {
      if (key.escape) {
        setMode("menu");
        setText("");
      } else if (key.return) {
        const { action } = OPTIONS[selectedIndex];
        onConfirm(text.trim() ? { action, text: text.trim() } : { action });
      } else if (key.backspace || key.delete) {
        setText((prev) => prev.slice(0, -1));
      } else if (char) {
        setText((prev) => prev + char);
      }
    }
  });

  const visible = lines.slice(offset, offset + VIEWPORT);
  const rangeEnd = Math.min(offset + VIEWPORT, lines.length);
  const scrollInfo =
    lines.length > VIEWPORT
      ? `  j/k scroll  (${offset + 1}–${rangeEnd} of ${lines.length})`
      : `  ${lines.length} line${lines.length !== 1 ? "s" : ""}`;

  const selected = OPTIONS[selectedIndex];

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="yellow" marginBottom={1}>
      {/* Header */}
      <Box paddingX={1}>
        <Text color="yellow" bold>{"⚠ file_manager write  "}</Text>
        <Text color="cyan" bold>{path}</Text>
        <Text color={isNew ? "green" : "magenta"} bold>{isNew ? "  [NEW FILE]" : "  [OVERWRITE]"}</Text>
      </Box>

      <Box borderStyle="single" borderColor="gray" flexDirection="column" paddingX={1}>
        {visible.map((line, i) => {
          if (line.kind === "added") {
            return <Text key={i} color="green">{"+ " + line.text}</Text>;
          } else if (line.kind === "removed") {
            return <Text key={i} color="red">{"- " + line.text}</Text>;
          } else {
            return <Text key={i} dimColor>{"  " + line.text}</Text>;
          }
        })}
      </Box>

      {/* Footer */}
      <Box paddingX={1} justifyContent="space-between">
        <Text dimColor>{scrollInfo}</Text>
        {mode === "menu" ? (
          <Box>
            {OPTIONS.map((opt, i) => (
              <Text key={opt.action} color={i === selectedIndex ? opt.color : undefined} bold={i === selectedIndex}>
                {i === selectedIndex ? "❯ " : "  "}{opt.label}{"  "}
              </Text>
            ))}
            <Text dimColor>{"↑↓ navigate  [enter] confirm  [type] add note  [esc] decline"}</Text>
          </Box>
        ) : (
          <Box>
            <Text color={selected.color} bold>{selected.hint + ": "}</Text>
            <Text>{text}</Text>
            <Text color="gray">{"█"}</Text>
            <Text dimColor>{"  [enter] confirm  [esc] back"}</Text>
          </Box>
        )}
      </Box>
    </Box>
  );
}
