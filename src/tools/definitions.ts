import type { Tool } from "./types.js";

export const TOOLS: Tool[] = [
  {
    name: "shell_exec",
    description: "Execute any shell command. Primary interface for all system operations. Returns stdout and stderr.",
    input_schema: {
      type: "object",
      properties: {
        command: { type: "string", description: "The shell command to execute" },
        timeout_ms: { type: "number", description: "Optional timeout in milliseconds (default 15000)" },
      },
      required: ["command"],
    },
  },
  {
    name: "file_manager",
    description: "CRUD file operations: read, write, delete, list directory, move, copy.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["read", "write", "delete", "list", "move", "copy"],
          description: "Operation to perform",
        },
        path: { type: "string", description: "Source file or directory path" },
        content: { type: "string", description: "Content to write (write only)" },
        destination: { type: "string", description: "Destination path (move/copy only)" },
      },
      required: ["operation", "path"],
    },
  },
  {
    name: "proc_monitor",
    description: "List, inspect, and kill processes. Resource management.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["list", "inspect", "kill"],
          description: "list: all processes; inspect: details for pid/name; kill: terminate by pid",
        },
        pid: { type: "number", description: "Process ID (inspect/kill)" },
        name: { type: "string", description: "Process name filter (list/inspect)" },
        signal: { type: "string", description: "Kill signal, e.g. SIGTERM, SIGKILL (default SIGTERM)" },
      },
      required: ["operation"],
    },
  },
  {
    name: "sys_telemetry",
    description: "Real-time CPU, RAM, and Disk usage stats. System health check.",
    input_schema: {
      type: "object",
      properties: {
        metric: {
          type: "string",
          enum: ["cpu", "ram", "disk", "all"],
          description: "Which metric to retrieve",
        },
      },
      required: ["metric"],
    },
  },
  {
    name: "net_tool",
    description: "Inspect open ports, active connections, IP config. Make HTTP requests with curl.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["ports", "connections", "ip", "curl"],
          description: "ports: listening ports; connections: active TCP; ip: interface config; curl: HTTP request",
        },
        url: { type: "string", description: "URL for curl operation" },
        curl_args: { type: "string", description: "Extra curl flags, e.g. '-H \"Authorization: Bearer ...\"'" },
      },
      required: ["operation"],
    },
  },
  {
    name: "svc_control",
    description: "Manage system daemons via launchctl (macOS) or systemctl (Linux). Start, stop, restart, status.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["start", "stop", "restart", "status", "list"],
          description: "Service operation",
        },
        service: { type: "string", description: "Service name or label (not required for list)" },
      },
      required: ["operation"],
    },
  },
  {
    name: "pkg_manager",
    description: "Install, update, remove, or list packages via brew (macOS), apt, or yum.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["install", "update", "remove", "list", "search"],
          description: "Package operation",
        },
        package: { type: "string", description: "Package name (not required for list/update)" },
        manager: {
          type: "string",
          enum: ["brew", "apt", "yum", "auto"],
          description: "Package manager to use. auto = detect from system (default)",
        },
      },
      required: ["operation"],
    },
  },
  {
    name: "perm_admin",
    description: "Check current user, sudo status, and modify file permissions (chmod/chown).",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["whoami", "sudo_check", "chmod", "chown", "stat"],
          description: "whoami: current user/groups; sudo_check: sudo privileges; chmod/chown: change permissions; stat: file metadata",
        },
        path: { type: "string", description: "File or directory path (chmod/chown/stat)" },
        permissions: { type: "string", description: "Permission string, e.g. '755' or 'u+x' (chmod)" },
        owner: { type: "string", description: "owner[:group] to set (chown)" },
      },
      required: ["operation"],
    },
  },
  {
    name: "cron_manager",
    description: "List, add, or remove crontab entries for scheduling background tasks.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["list", "add", "remove"],
          description: "list: show crontab; add: append entry; remove: delete line matching pattern",
        },
        schedule: { type: "string", description: "Cron schedule expression, e.g. '0 * * * *' (add only)" },
        command: { type: "string", description: "Command to schedule (add only)" },
        pattern: { type: "string", description: "String pattern to match and remove (remove only)" },
      },
      required: ["operation"],
    },
  },
  {
    name: "log_streamer",
    description: "Tail and grep system or application logs for real-time debugging.",
    input_schema: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["tail", "grep", "tail_grep"],
          description: "tail: last N lines; grep: search pattern; tail_grep: tail then filter",
        },
        log_file: { type: "string", description: "Path to log file, or 'syslog'/'system' for OS log" },
        lines: { type: "number", description: "Number of lines to tail (default 50)" },
        pattern: { type: "string", description: "Grep pattern (grep/tail_grep only)" },
      },
      required: ["operation", "log_file"],
    },
  },
];
