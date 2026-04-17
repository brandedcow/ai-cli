import { Box, Text, useInput } from "ink";

interface ConfirmBarProps {
  name: string;
  input: Record<string, unknown>;
  onConfirm: (approved: boolean) => void;
}

export function ConfirmBar({ name, input, onConfirm }: ConfirmBarProps) {
  const inputStr = JSON.stringify(input);
  const shortInput = inputStr.length > 80 ? inputStr.slice(0, 80) + "…" : inputStr;

  useInput((char, key) => {
    if (char === "y" || char === "Y") {
      onConfirm(true);
    } else if (char === "n" || char === "N" || key.escape || key.return) {
      onConfirm(false);
    }
  });

  return (
    <Box paddingLeft={2} marginBottom={1}>
      <Text color="yellow" bold>{"⚠ Run "}</Text>
      <Text color="cyan" bold>{name}</Text>
      <Text dimColor>{" " + shortInput}</Text>
      <Text color="yellow" bold>{"? [y/N] "}</Text>
    </Box>
  );
}
