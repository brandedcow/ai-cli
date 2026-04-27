import { mkdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { writeAtomicSync } from "./fs.js";

export function savePlanToFile(content: string): string {
  const plansDir = join(homedir(), ".ai-cli", "plans");
  
  // Ensure directory exists
  mkdirSync(plansDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `pn-${timestamp}.md`;
  const filePath = join(plansDir, filename);

  writeAtomicSync(filePath, content);
  
  return filePath;
}
