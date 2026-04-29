import { Box, Text } from "ink";
import { getCommandLabel } from "./ToolCall.js";

export type ConfirmationRecord = {
  name: string;
  input: Record<string, unknown>;
  action: "approve" | "trust" | "decline" | "block";
};

export function ConfirmationItem({ record }: { record: ConfirmationRecord }) {
  const commandLabel = getCommandLabel(record.name, record.input);

  const badge =
    record.action === "approve"
      ? { label: "ALLOWED", color: "green" as const }
      : record.action === "trust"
      ? { label: "TRUSTED", color: "blue" as const }
      : record.action === "decline"
      ? { label: "DECLINED", color: "red" as const }
      : { label: "BLOCKED", color: "yellow" as const };

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Box gap={1}>
        <Text color="cyan" bold>{commandLabel}</Text>
        <Text color={badge.color} bold>{"[" + badge.label + "]"}</Text>
      </Box>
    </Box>
  );
}
