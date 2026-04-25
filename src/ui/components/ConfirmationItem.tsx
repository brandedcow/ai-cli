import { Box, Text } from "ink";
import { getCommandLabel } from "./ToolCall.js";

export type ConfirmationRecord = {
  name: string;
  input: Record<string, unknown>;
  action: "allow" | "discuss" | "decline" | "block";
  text?: string;
};

export function ConfirmationItem({ record }: { record: ConfirmationRecord }) {
  const commandLabel = getCommandLabel(record.name, record.input);

  const badge =
    record.action === "allow"
      ? { label: "ALLOWED", color: "green" as const }
      : record.action === "decline"
      ? { label: "DECLINED", color: "red" as const }
      : record.action === "block"
      ? { label: "BLOCKED", color: "yellow" as const }
      : { label: "DISCUSSED", color: "blue" as const };

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Box gap={1}>
        <Text color="cyan" bold>{commandLabel}</Text>
        <Text color={badge.color} bold>{"[" + badge.label + "]"}</Text>
      </Box>
      {record.text && (
        <Text dimColor>{"  " + record.text}</Text>
      )}
    </Box>
  );
}
