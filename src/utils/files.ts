import { readdirSync, statSync } from "fs";
import { join, relative, extname } from "path";

export interface FileEntry {
  name: string;
  relativePath: string;
}

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  ".turbo",
  ".cache",
  "out",
]);

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".webp", ".svg",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".zip", ".tar", ".gz", ".bz2", ".7z", ".rar",
  ".exe", ".bin", ".dll", ".so", ".dylib", ".o", ".a",
  ".mp3", ".mp4", ".wav", ".avi", ".mov", ".mkv",
  ".ttf", ".otf", ".woff", ".woff2", ".eot",
  ".sqlite", ".db",
]);

const MAX_FILE_SIZE = 100 * 1024; // 100KB

export function scanFiles(cwd: string): FileEntry[] {
  const results: FileEntry[] = [];
  collect(cwd, cwd, results);
  return results;
}

function collect(base: string, dir: string, results: FileEntry[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.startsWith(".") && entry !== ".env") continue;

    const fullPath = join(dir, entry);
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry)) {
        collect(base, fullPath, results);
      }
    } else if (stat.isFile()) {
      const ext = extname(entry).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) continue;
      if (stat.size > MAX_FILE_SIZE) continue;

      const rel = relative(base, fullPath);
      results.push({ name: entry, relativePath: rel });
    }
  }
}

const EXT_LANG_MAP: Record<string, string> = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".js": "js",
  ".jsx": "jsx",
  ".mjs": "js",
  ".cjs": "js",
  ".json": "json",
  ".md": "md",
  ".mdx": "mdx",
  ".py": "python",
  ".rb": "ruby",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".c": "c",
  ".cpp": "cpp",
  ".h": "c",
  ".hpp": "cpp",
  ".cs": "csharp",
  ".sh": "bash",
  ".zsh": "bash",
  ".bash": "bash",
  ".fish": "fish",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".toml": "toml",
  ".env": "bash",
  ".css": "css",
  ".scss": "scss",
  ".less": "less",
  ".html": "html",
  ".xml": "xml",
  ".sql": "sql",
  ".graphql": "graphql",
  ".proto": "protobuf",
  ".tf": "hcl",
  ".lua": "lua",
  ".vim": "vim",
  ".dockerfile": "dockerfile",
};

export function inferLanguage(filePath: string): string {
  const base = filePath.split("/").pop() ?? filePath;
  if (base.toLowerCase() === "dockerfile") return "dockerfile";
  const ext = extname(filePath).toLowerCase();
  return EXT_LANG_MAP[ext] ?? "text";
}
