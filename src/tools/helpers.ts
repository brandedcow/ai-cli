import { execSync, spawnSync } from "child_process";
import { platform } from "os";

// ---------------------------------------------------------------------------
// sh — runs a shell command, throws on non-zero exit (callers set isError)
// ---------------------------------------------------------------------------

let sh_impl = (cmd: string, timeout = 15000, cwd?: string): string => {
  const out = execSync(cmd, { timeout, cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  return out.trim() || "(no output)";
};

export function setSh(impl: typeof sh_impl) {
  sh_impl = impl;
}

export function sh(cmd: string, timeout = 15000, cwd?: string): string {
  return sh_impl(cmd, timeout, cwd);
}

// ---------------------------------------------------------------------------
// spawnSafe — runs a command with an explicit arg array (no shell injection).
// Returns stdout/stderr/exitCode; throws only on system-level errors (ENOENT,
// ETIMEDOUT, etc.).  Callers inspect exitCode to decide isError.
// ---------------------------------------------------------------------------

export interface SpawnResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

let spawnSafe_impl = (
  cmd: string,
  args: string[],
  opts?: { timeout?: number; cwd?: string }
): SpawnResult => {
  const result = spawnSync(cmd, args, {
    timeout: opts?.timeout ?? 15000,
    cwd: opts?.cwd,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (result.error) throw result.error;
  return {
    stdout: (result.stdout as string)?.trim() ?? "",
    stderr: (result.stderr as string)?.trim() ?? "",
    exitCode: result.status ?? 1,
  };
};

export function setSpawnSafe(impl: typeof spawnSafe_impl) {
  spawnSafe_impl = impl;
}

export function spawnSafe(
  cmd: string,
  args: string[],
  opts?: { timeout?: number; cwd?: string }
): SpawnResult {
  return spawnSafe_impl(cmd, args, opts);
}

// ---------------------------------------------------------------------------
// Platform helpers
// ---------------------------------------------------------------------------

let IS_MAC_VAL = platform() === "darwin";

export function setIsMac(val: boolean) {
  IS_MAC_VAL = val;
}

export function getIsMac() {
  return IS_MAC_VAL;
}
