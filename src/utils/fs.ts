import * as fs from "fs";

/**
 * Write content to a temporary file then rename to the target path for atomicity.
 * This prevents data loss if the process crashes during a write.
 */
export function writeAtomicSync(filepath: string, content: string): void {
  const tmpPath = `${filepath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, "utf-8");
    fs.renameSync(tmpPath, filepath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore cleanup errors */
    }
    throw err;
  }
}
