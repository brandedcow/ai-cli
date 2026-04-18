import { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { ToolConfirmAction } from "../chat.js";

interface ConfirmBarProps {
  name: string;
  input: Record<string, unknown>;
  onConfirm: (result: ToolConfirmAction) => void;
}

type Mode = "choose" | "question" | "discuss";

export function ConfirmBar({ name, input, onConfirm }: ConfirmBarProps) {
  const inputStr = JSON.stringify(input);
  const shortInput = inputStr.length > 80 ? inputStr.slice(0, 80) + "…" : inputStr;
  const [mode, setMode] = useState<Mode>("choose");
  const [text, setText] = useState("");

  useInput((char, key) => {
    if (mode === "choose") {
      if (char === "y" || char === "Y") {
        onConfirm({ action: "allow" });
      } else if (char === "n" || char === "N" || key.escape) {
        onConfirm({ action: "decline" });
      } else if (char === "?") {
        setMode("question");
      } else if (char === "d" || char === "D") {
        setMode("discuss");
      }
    } else {
      if (key.escape) {
        setMode("choose");
        setText("");
      } else if (key.return) {
        if (text.trim()) {
          onConfirm({ action: mode, text: text.trim() });
        }
      } else if (key.backspace || key.delete) {
        setText((prev) => prev.slice(0, -1));
      } else if (char) {
        setText((prev) => prev + char);
      }
    }
  });

  if (mode === "question" || mode === "discuss") {
    const label = mode === "question" ? "Question" : "Discuss";
    return (
      <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
        <Box>
          <Text color="yellow" bold>{"⚠ Run "}</Text>
          <Text color="cyan" bold>{name}</Text>
          <Text dimColor>{" " + shortInput}</Text>
        </Box>
        <Box>
          <Text color="magenta" bold>{label + ": "}</Text>
          <Text>{text}</Text>
          <Text color="gray">{"█"}</Text>
          <Text dimColor>{"  [enter] send  [esc] back"}</Text>
        </Box>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
      <Box>
        <Text color="yellow" bold>{"⚠ Run "}</Text>
        <Text color="cyan" bold>{name}</Text>
        <Text dimColor>{" " + shortInput}</Text>
      </Box>
      <Box>
        <Text color="green" bold>{"[y] allow  "}</Text>
        <Text color="magenta" bold>{"[?] question  "}</Text>
        <Text color="blue" bold>{"[d] discuss  "}</Text>
        <Text color="red" bold>{"[n] decline"}</Text>
      </Box>
    </Box>
  );
}
