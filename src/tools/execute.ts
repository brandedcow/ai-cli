import { execSync } from "child_process";
import { readFileSync, unlinkSync, readdirSync, cpSync, renameSync, statSync } from "fs";
import { writeAtomicSync } from "../utils/fs.js";
import { isSafePath } from "../utils/paths.js";
import { sh, getIsMac } from "./helpers.js";
import type { ToolInput } from "./types.js";

function handleShellExec(input: ToolInput): string {
  const cmd = input.command as string;
  const timeout = typeof input.timeout_ms === "number" ? input.timeout_ms : 15000;
  return sh(cmd, timeout);
}

function handleFileManager(input: ToolInput): string {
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

function handleProcMonitor(input: ToolInput): string {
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

function handleSysTelemetry(input: ToolInput): string {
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

function handleNetTool(input: ToolInput): string {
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

function handleSvcControl(input: ToolInput): string {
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

function handlePkgManager(input: ToolInput): string {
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

function handlePermAdmin(input: ToolInput): string {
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

function handleCronManager(input: ToolInput): string {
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

function handleLogStreamer(input: ToolInput): string {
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

export function executeTool(name: string, input: ToolInput): { ok: boolean; result: string } {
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
