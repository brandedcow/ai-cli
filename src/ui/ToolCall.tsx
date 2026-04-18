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

  const statusIcon = record.status === "success" ? "🟢" : record.status === "denied" ? "❌" : record.status === "error" ? "🔴" : "⚙";

  const shortResult = record.result.length > 200 ? record.result.slice(0, 200) + "…" : record.result;
  const outputLines = shortResult.split("\n");

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Text color="yellow" bold>
        {statusIcon} {record.name}
      </Text>
      <Text dimColor>{"  in  "}{shortInput}</Text>
      <Box flexDirection="column" paddingLeft={2} borderStyle="single" borderColor="gray" borderLeft borderRight={false} borderTop={false} borderBottom={false}>
        {outputLines.map((line, i) => (
          <Text key={i} color="greenBright">{line}</Text>
        ))}
      </Box>
    </Box>
  );
}
