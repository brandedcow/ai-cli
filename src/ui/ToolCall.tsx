import { Box, Text } from "ink";

export type ToolCallRecord = {
  name: string;
  input: Record<string, unknown>;
  result: string;
};

export function ToolCall({ record }: { record: ToolCallRecord }) {
  const inputStr = JSON.stringify(record.input);
  const shortInput = inputStr.length > 100 ? inputStr.slice(0, 100) + "…" : inputStr;
  const shortResult =
    record.result.length > 200 ? record.result.slice(0, 200) + "…" : record.result;

  return (
    <Box flexDirection="column" marginBottom={1} paddingLeft={2}>
      <Text color="yellow" bold>
        ⚙ {record.name}
      </Text>
      <Text dimColor>{"  in  "}{shortInput}</Text>
      <Text dimColor>{"  out "}{shortResult}</Text>
    </Box>
  );
}
