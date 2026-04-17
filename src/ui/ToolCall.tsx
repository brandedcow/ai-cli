import { Box, Text } from "ink";
import { type ToolStatus } from "../tools.js";

export type ToolCallRecord = {
  name: string;
  input: Record<string, unknown>;
  result: string;
  status?: ToolStatus;
};

export function ToolCall({ record }: { record: ToolCallRecord }) {
  const inputStr = JSON.stringify(record.input);
  const shortInput = inputStr.length > 100 ? inputStr.slice(0, 100) + "…" : inputStr;
  const shortResult =
    record.result.length > 200 ? record.result.slice(0, 200) + "…" : record.result;

  const statusIcon = record.status === "success" ? "🟢" : record.status === "denied" ? "❌" : record.status === "error" ? "🔴" : "⚙";

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Text color="yellow" bold>
        {statusIcon} {record.name}
      </Text>
      <Text dimColor>{"  in  "}{shortInput}</Text>
      <Text dimColor>{"  out "}{shortResult}</Text>
    </Box>
  );
}
