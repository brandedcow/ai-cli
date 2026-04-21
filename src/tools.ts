import { execSync } from "child_process";
import { readFileSync, unlinkSync, readdirSync, cpSync, renameSync, statSync, existsSync } from "fs";
import { platform } from "os";
import type Anthropic from "@anthropic-ai/sdk";
import { writeAtomicSync } from "./utils/fs.js";
import { isSafePath } from "./utils/paths.js";

export type Tool = Anthropic.Tool;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let sh_impl = (cmd: string, timeout = 15000): string => {
  try {
    const out = execSync(cmd, { timeout, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
    return out.trim() || "(no output)";
  } catch (err: unknown) {
    const e = err as { stderr?: Buffer; stdout?: Buffer; message?: string };
    const stderr = e.stderr?.toString().trim();
    const stdout = e.stdout?.toString().trim();
    return [stderr, stdout].filter(Boolean).join("\n") || e.message || String(err);
  }
};

export function setSh(impl: typeof sh_impl) {
  sh_impl = impl;
}

function sh(cmd: string, timeout = 15000): string {
  return sh_impl(cmd, timeout);
}

let IS_MAC_VAL = platform() === "darwin";

export function setIsMac(val: boolean) {
  IS_MAC_VAL = val;
}

function getIsMac() {
  return IS_MAC_VAL;
}

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Tool handlers
// ---------------------------------------------------------------------------

type Input = Record<string, unknown>;

function handleShellExec(input: Input): string {
  const cmd = input.command as string;
  const timeout = typeof input.timeout_ms === "number" ? input.timeout_ms : 15000;
  return sh(cmd, timeout);
}

function handleFileManager(input: Input): string {
  const op = input.operation as string;
  const path = input.path as string;

  switch (op) {
    case "read":
      return readFileSync(path, "utf8");
    case "write": {
      if (!isSafePath(path)) {
        return `Permission denied: path "${path}" is outside the current working directory. Ask the user for permission to proceed or use a shell command.`;
      }
      const content = (input.content as string) ?? "";
      writeAtomicSync(path, content);
      return `Written ${content.length} bytes to ${path}`;
    }
    case "delete": {
      if (!isSafePath(path)) {
        return `Permission denied: path "${path}" is outside the current working directory. Ask the user for permission to proceed or use a shell command.`;
      }
      unlinkSync(path);
      return `Deleted ${path}`;
    }
    case "list": {
      const entries = readdirSync(path, { withFileTypes: true });
      return entries.map((e) => `${e.isDirectory() ? "d" : "-"} ${e.name}`).join("\n") || "(empty)";
    }
    case "move": {
      const dest = input.destination as string;
      if (!isSafePath(path) || !isSafePath(dest)) {
        return `Permission denied: path or destination is outside the current working directory. Ask the user for permission to proceed or use a shell command.`;
      }
      renameSync(path, dest);
      return `Moved ${path} → ${dest}`;
    }
    case "copy": {
      const dest = input.destination as string;
      if (!isSafePath(path) || !isSafePath(dest)) {
        return `Permission denied: path or destination is outside the current working directory. Ask the user for permission to proceed or use a shell command.`;
      }
      cpSync(path, dest, { recursive: true });
      return `Copied ${path} → ${dest}`;
    }
    default:
      return `Unknown operation: ${op}`;
  }
}

function handleProcMonitor(input: Input): string {
  const op = input.operation as string;

  switch (op) {
    case "list": {
      const filter = input.name ? `| grep -i "${input.name}"` : "";
      return sh(`ps aux ${filter}`);
    }
    case "inspect": {
      if (input.pid) return sh(`ps -p ${input.pid} -o pid,ppid,user,%cpu,%mem,stat,command`);
      if (input.name) return sh(`ps aux | grep -i "${input.name}" | grep -v grep`);
      return "Provide pid or name";
    }
    case "kill": {
      if (!input.pid) return "pid required to kill";
      const sig = (input.signal as string) ?? "SIGTERM";
      return sh(`kill -${sig} ${input.pid}`);
    }
    default:
      return `Unknown operation: ${op}`;
  }
}

function handleSysTelemetry(input: Input): string {
  const metric = input.metric as string;
  const parts: string[] = [];

  if (metric === "cpu" || metric === "all") {
    if (getIsMac()) {
      parts.push("=== CPU ===\n" + sh(`top -l 1 -n 0 | grep -E "^CPU"`));
    } else {
      parts.push("=== CPU ===\n" + sh(`top -bn1 | grep -E "^%Cpu"`));
    }
  }

  if (metric === "ram" || metric === "all") {
    if (getIsMac()) {
      parts.push("=== RAM ===\n" + sh(`vm_stat | head -10`));
    } else {
      parts.push("=== RAM ===\n" + sh(`free -h`));
    }
  }

  if (metric === "disk" || metric === "all") {
    parts.push("=== DISK ===\n" + sh(`df -h`));
  }

  return parts.join("\n\n") || "(no data)";
}

function handleNetTool(input: Input): string {
  const op = input.operation as string;

  switch (op) {
    case "ports":
      return sh(getIsMac() ? `lsof -iTCP -sTCP:LISTEN -n -P` : `ss -tlnp`);
    case "connections":
      return sh(getIsMac() ? `netstat -an | grep -E "ESTABLISHED|LISTEN"` : `ss -tnp`);
    case "ip":
      return sh(getIsMac() ? `ifconfig` : `ip addr show`);
    case "curl": {
      if (!input.url) return "url required for curl";
      const args = (input.curl_args as string) ?? "";
      return sh(`curl -s ${args} "${input.url}"`, 30000);
    }
    default:
      return `Unknown operation: ${op}`;
  }
}

function handleSvcControl(input: Input): string {
  const op = input.operation as string;
  const svc = input.service as string | undefined;

  if (getIsMac()) {
    switch (op) {
      case "list":
        return sh(`launchctl list`);
      case "status":
        if (!svc) return "service required";
        return sh(`launchctl list | grep "${svc}"`);
      case "start":
        if (!svc) return "service required";
        return sh(`launchctl start "${svc}"`);
      case "stop":
        if (!svc) return "service required";
        return sh(`launchctl stop "${svc}"`);
      case "restart":
        if (!svc) return "service required";
        return sh(`launchctl stop "${svc}" && launchctl start "${svc}"`);
    }
  } else {
    switch (op) {
      case "list":
        return sh(`systemctl list-units --type=service --state=running`);
      case "status":
        if (!svc) return "service required";
        return sh(`systemctl status "${svc}"`);
      case "start":
        if (!svc) return "service required";
        return sh(`systemctl start "${svc}"`);
      case "stop":
        if (!svc) return "service required";
        return sh(`systemctl stop "${svc}"`);
      case "restart":
        if (!svc) return "service required";
        return sh(`systemctl restart "${svc}"`);
    }
  }

  return `Unknown operation: ${op}`;
}

function detectPkgManager(preferred?: string): string {
  if (preferred && preferred !== "auto") return preferred;
  if (getIsMac()) return "brew";
  try { execSync("which apt", { stdio: "pipe" }); return "apt"; } catch { /* skip */ }
  try { execSync("which yum", { stdio: "pipe" }); return "yum"; } catch { /* skip */ }
  return "brew";
}

function handlePkgManager(input: Input): string {
  const op = input.operation as string;
  const pkg = input.package as string | undefined;
  const mgr = detectPkgManager(input.manager as string | undefined);

  const cmds: Record<string, Record<string, string>> = {
    brew:    { install: `brew install ${pkg}`, update: `brew upgrade ${pkg ?? ""}`, remove: `brew uninstall ${pkg}`, list: `brew list`, search: `brew search ${pkg}` },
    apt:     { install: `apt-get install -y ${pkg}`, update: `apt-get upgrade -y ${pkg ?? ""}`, remove: `apt-get remove -y ${pkg}`, list: `apt list --installed`, search: `apt-cache search ${pkg}` },
    yum:     { install: `yum install -y ${pkg}`, update: `yum update -y ${pkg ?? ""}`, remove: `yum remove -y ${pkg}`, list: `yum list installed`, search: `yum search ${pkg}` },
  };

  const cmd = cmds[mgr]?.[op];
  if (!cmd) return `Unknown manager/operation: ${mgr}/${op}`;
  return sh(cmd, 60000);
}

function handlePermAdmin(input: Input): string {
  const op = input.operation as string;

  switch (op) {
    case "whoami":
      return sh(`id && groups`);
    case "sudo_check":
      return sh(`sudo -n true 2>&1 && echo "sudo: available" || echo "sudo: requires password or not allowed"`);
    case "chmod": {
      if (!input.path || !input.permissions) return "path and permissions required";
      return sh(`chmod ${input.permissions} "${input.path}"`);
    }
    case "chown": {
      if (!input.path || !input.owner) return "path and owner required";
      return sh(`chown ${input.owner} "${input.path}"`);
    }
    case "stat": {
      if (!input.path) return "path required";
      try {
        const s = statSync(input.path as string);
        return JSON.stringify({ size: s.size, mode: s.mode.toString(8), uid: s.uid, gid: s.gid, mtime: s.mtime }, null, 2);
      } catch (e) {
        return String(e);
      }
    }
    default:
      return `Unknown operation: ${op}`;
  }
}

function handleCronManager(input: Input): string {
  const op = input.operation as string;

  switch (op) {
    case "list":
      return sh(`crontab -l 2>/dev/null || echo "(no crontab)"`);
    case "add": {
      if (!input.schedule || !input.command) return "schedule and command required";
      const entry = `${input.schedule} ${input.command}`;
      return sh(`(crontab -l 2>/dev/null; echo "${entry}") | crontab -`);
    }
    case "remove": {
      if (!input.pattern) return "pattern required";
      return sh(`crontab -l 2>/dev/null | grep -v "${input.pattern}" | crontab -`);
    }
    default:
      return `Unknown operation: ${op}`;
  }
}

function handleLogStreamer(input: Input): string {
  const op = input.operation as string;
  const lines = typeof input.lines === "number" ? input.lines : 50;
  const pattern = input.pattern as string | undefined;

  let logPath = input.log_file as string;
  if (logPath === "syslog" || logPath === "system") {
    logPath = getIsMac() ? "/var/log/system.log" : "/var/log/syslog";
  }

  switch (op) {
    case "tail":
      return sh(`tail -n ${lines} "${logPath}"`);
    case "grep":
      if (!pattern) return "pattern required for grep";
      return sh(`grep -i "${pattern}" "${logPath}" | tail -n ${lines}`);
    case "tail_grep":
      if (!pattern) return "pattern required for tail_grep";
      return sh(`tail -n ${lines} "${logPath}" | grep -i "${pattern}"`);
    default:
      return `Unknown operation: ${op}`;
  }
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

export function executeTool(name: string, input: Record<string, unknown>): { ok: boolean; result: string } {
  try {
    switch (name) {
      case "shell_exec":    return { ok: true, result: handleShellExec(input) };
      case "file_manager":  return { ok: true, result: handleFileManager(input) };
      case "proc_monitor":  return { ok: true, result: handleProcMonitor(input) };
      case "sys_telemetry": return { ok: true, result: handleSysTelemetry(input) };
      case "net_tool":      return { ok: true, result: handleNetTool(input) };
      case "svc_control":   return { ok: true, result: handleSvcControl(input) };
      case "pkg_manager":   return { ok: true, result: handlePkgManager(input) };
      case "perm_admin":    return { ok: true, result: handlePermAdmin(input) };
      case "cron_manager":  return { ok: true, result: handleCronManager(input) };
      case "log_streamer":  return { ok: true, result: handleLogStreamer(input) };
      default:              return { ok: false, result: `Unknown tool: ${name}` };
    }
  } catch (err: unknown) {
    return { ok: false, result: err instanceof Error ? err.message : String(err) };
  }
}

export type ToolStatus = "success" | "denied" | "error";

// ---------------------------------------------------------------------------
// Ollama format
// ---------------------------------------------------------------------------

export interface OllamaTool {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

export function toOllamaTools(tools: Tool[]): OllamaTool[] {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description ?? "",
      parameters: t.input_schema,
    },
  }));
}

export function getToolsDisplay(): string {
  return TOOLS.map((t) => {
    const schema = t.input_schema as {
      properties?: Record<string, { enum?: string[] }>;
    };
    const ops = schema.properties?.["operation"]?.enum;
    const nameLine = ops ? `${t.name}  [${ops.join("|")}]` : t.name;
    return `${nameLine}\n  ${t.description}`;
  }).join("\n\n");
}

export function getToolsSummary(): string {
  const summary = TOOLS.map((t) => `- **${t.name}**: ${t.description}`).join("\n");
  return `\n\n# AVAILABLE TOOLS\nYou have access to the following local tools. Use them proactively to fulfill the user's request. Choose the most efficient tool for each task.\n\n${summary}`;
}
