import { resolve, isAbsolute, relative } from "path";
import { homedir, tmpdir } from "os";

/**
 * Check if a target path is inside the current working directory, 
 * the ~/.ai-cli configuration directory, or the OS temp directory.
 */
export function isSafePath(
  targetPath: string, 
  cwdOverride?: string, 
  configDirOverride?: string, 
  tempDirOverride?: string
): boolean {
  const cwd = cwdOverride || process.cwd();
  const absolutePath = resolve(cwd, targetPath);
  const configDir = configDirOverride || resolve(homedir(), ".ai-cli");
  const tempDir = tempDirOverride || tmpdir();

  // Check if targetPath is inside CWD
  const isInsideCwd = !relative(cwd, absolutePath).startsWith("..");

  // Check if targetPath is inside configuration directory
  const isInsideConfig = !relative(configDir, absolutePath).startsWith("..");

  // Check if targetPath is inside OS temp directory
  const isInsideTemp = !relative(tempDir, absolutePath).startsWith("..");

  return isInsideCwd || isInsideConfig || isInsideTemp;
}
