import { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { ToolConfirmAction } from "../chat.js";

interface ConfirmBarProps {
  name: string;
  input: Record<string, unknown>;
  onConfirm: (result: ToolConfirmAction) => void;
}

type Action = "allow" | "discuss" | "decline";
type Mode = "menu" | "input";

const OPTIONS: { label: string; action: Action; color: string; hint: string }[] = [
  { label: "Allow",   action: "allow",   color: "green",  hint: "Add note (optional)" },
  { label: "Discuss", action: "discuss",  color: "blue",   hint: "Message" },
  { label: "Decline", action: "decline",  color: "red",    hint: "Add note (optional)" },
];

export function ConfirmBar({ name, input, onConfirm }: ConfirmBarProps) {
  const inputStr = JSON.stringify(input);
  const shortInput = inputStr.length > 80 ? inputStr.slice(0, 80) + "…" : inputStr;
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("menu");
  const [text, setText] = useState("");

  useInput((char, key) => {
    if (mode === "menu") {
      if (key.upArrow) {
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

  const selected = OPTIONS[selectedIndex];

  return (
    <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
      <Box>
        <Text color="yellow" bold>{"⚠ Run "}</Text>
        <Text color="cyan" bold>{name}</Text>
        <Text dimColor>{" " + shortInput}</Text>
      </Box>
      {mode === "menu" ? (
        <Box flexDirection="column">
          {OPTIONS.map((opt, i) => (
            <Box key={opt.action}>
              <Text color={i === selectedIndex ? opt.color : undefined} bold={i === selectedIndex}>
                {i === selectedIndex ? "❯ " : "  "}{opt.label}
              </Text>
            </Box>
          ))}
          <Text dimColor>{"  ↑↓ navigate  [enter] confirm  [type] add note  [esc] decline"}</Text>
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
  );
}
