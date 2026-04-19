import { Box, Text } from "ink";
import { type ToolStatus } from "../tools.js";

export type ToolCallRecord = {
  name: string;
  input: Record<string, unknown>;
  result: string;
  status?: ToolStatus;
};

export function getCommandLabel(name: string, input: Record<string, unknown>): string {
  switch (name) {
    case "shell_exec":
      return String(input.command ?? "");
    case "file_manager":
      return `${input.operation} ${input.path}${input.destination ? " → " + input.destination : ""}`;
    case "proc_monitor":
      return `${input.action ?? "list"}${input.pid ? " pid=" + input.pid : ""}`;
    case "net_tool":
      return `${input.operation} ${input.target ?? ""}`.trim();
    case "svc_control":
      return `${input.action} ${input.service ?? ""}`.trim();
    case "pkg_manager":
      return `${input.action} ${input.packages ?? ""}`.trim();
    case "perm_admin":
      return `${input.action} ${input.path ?? ""}`.trim();
    case "cron_manager":
      return `${input.action}${input.job_id ? " " + input.job_id : ""}`;
    case "log_streamer":
      return `${input.source ?? ""}${input.lines ? " -n " + input.lines : ""}`;
    case "sys_telemetry":
      return String(input.metric ?? name);
    default:
      return JSON.stringify(input);
  }
}

export function ToolCall({ record }: { record: ToolCallRecord }) {
  const commandLabel = getCommandLabel(record.name, record.input);
  const statusIcon = record.status === "success" ? "🟢" : record.status === "denied" ? "❌" : record.status === "error" ? "🔴" : "⚙";
  const outputLines = record.result.split("\n");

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
