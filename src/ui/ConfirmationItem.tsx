import { Box, Text } from "ink";

export type ConfirmationRecord = {
  name: string;
  input: Record<string, unknown>;
  action: "allow" | "decline" | "discuss";
  text?: string;
};

export function ConfirmationItem({ record }: { record: ConfirmationRecord }) {
  const inputStr = JSON.stringify(record.input);
  const shortInput = inputStr.length > 80 ? inputStr.slice(0, 80) + "…" : inputStr;

  const badge =
    record.action === "allow"
      ? { label: "ALLOWED", color: "green" as const }
      : record.action === "decline"
        ? { label: "DECLINED", color: "red" as const }
        : { label: "DISCUSSED", color: "blue" as const };

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Box gap={1}>
        <Text color="yellow" bold>{record.name}</Text>
        <Text dimColor>{shortInput}</Text>
        <Text color={badge.color} bold>{"[" + badge.label + "]"}</Text>
      </Box>
      {record.text && (
        <Text dimColor>{"  " + record.text}</Text>
      )}
    </Box>
  );
}
