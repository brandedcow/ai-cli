import { Box, Text } from "ink";
import { type ToolStatus, getToolLabel } from "../../tools/index.js";

export type ToolCallRecord = {
  name: string;
  input: Record<string, unknown>;
  result: string;
  status?: ToolStatus;
};

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max) + "…";
}

export function getCommandLabel(name: string, input: Record<string, unknown>): string {
  return truncate(getToolLabel(name, input), 100);
}

export function ToolCall({ record }: { record: ToolCallRecord }) {
  const commandLabel = getCommandLabel(record.name, record.input);
  const statusIcon = record.status === "success" ? "🟢" : record.status === "denied" ? "❌" : record.status === "error" ? "🔴" : "⚙";
  const result = truncate(record.result, 200);
  const outputLines = result.split("\n");

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Text color="yellow" bold>
        {statusIcon} {commandLabel}
      </Text>
      <Box flexDirection="column" paddingLeft={2} borderStyle="single" borderColor="gray" borderLeft borderRight={false} borderTop={false} borderBottom={false}>
        {outputLines.map((line, i) => (
          <Text key={i} color="greenBright">{line}</Text>
        ))}
      </Box>
    </Box>
  );
}
