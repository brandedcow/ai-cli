import { execSync } from "child_process";
import { platform } from "os";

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

export function sh(cmd: string, timeout = 15000): string {
  return sh_impl(cmd, timeout);
}

let IS_MAC_VAL = platform() === "darwin";

export function setIsMac(val: boolean) {
  IS_MAC_VAL = val;
}

export function getIsMac() {
  return IS_MAC_VAL;
}
