import { Box, Text } from "ink";
import { type ToolStatus } from "../../tools/index.js";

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
  let label = "";
  switch (name) {
    case "shell_exec":
      label = String(input.command ?? "");
      break;
    case "file_manager":
      label = `${input.operation} ${input.path}${input.destination ? " → " + input.destination : ""}`;
      break;
    case "proc_monitor":
      label = `${input.action ?? "list"}${input.pid ? " pid=" + input.pid : ""}`;
      break;
    case "net_tool":
      label = `${input.operation} ${input.target ?? ""}`.trim();
      break;
    case "svc_control":
      label = `${input.action} ${input.service ?? ""}`.trim();
      break;
    case "pkg_manager":
      label = `${input.action} ${input.packages ?? ""}`.trim();
      break;
    case "perm_admin":
      label = `${input.action} ${input.path ?? ""}`.trim();
      break;
    case "cron_manager":
      label = `${input.action}${input.job_id ? " " + input.job_id : ""}`;
      break;
    case "log_streamer":
      label = `${input.source ?? ""}${input.lines ? " -n " + input.lines : ""}`;
      break;
    case "sys_telemetry":
      label = String(input.metric ?? name);
      break;
    default:
      label = JSON.stringify(input);
  }
  return truncate(label, 100);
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
