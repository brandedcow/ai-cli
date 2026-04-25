import { readFileSync, unlinkSync, mkdirSync, existsSync, readdirSync } from "fs";
import { join, basename } from "path";
import { parse, stringify } from "yaml";
import { writeAtomicSync } from "../utils/fs.js";

export interface Resource {
  name: string;
  description?: string;
  prompt: string;
}

export type ParseFn<T> = (raw: string, filepath: string) => T;
export type SerializeFn<T> = (item: T) => string;

export class ResourceManager<T extends Resource> {
  constructor(
    private dir: string,
    private extension: string,
    private parse: ParseFn<T>,
    private serialize: SerializeFn<T>
  ) {}

  init(): void {
    try {
      mkdirSync(this.dir, { recursive: true });
    } catch (err) {
      throw new Error(`Cannot create directory at ${this.dir}. Please check permissions.`);
    }
  }

  list(): string[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((f) => f.endsWith(this.extension) && !f.endsWith(".tmp"))
      .map((f) => f.slice(0, -this.extension.length))
      .sort();
  }

  getFilePath(name: string): string {
    return join(this.dir, `${name}${this.extension}`);
  }

  exists(name: string): boolean {
    return existsSync(this.getFilePath(name));
  }

  load(name: string): T {
    const filepath = this.getFilePath(name);
    if (!existsSync(filepath)) {
      throw new Error(`Resource not found: "${name}" at ${filepath}`);
    }
    const raw = readFileSync(filepath, "utf-8");
    return this.parse(raw, filepath);
  }

  save(item: T): void {
    this.init();
    const filepath = this.getFilePath(item.name);
    const content = this.serialize(item);
    writeAtomicSync(filepath, content);
  }

  remove(name: string): void {
    const filepath = this.getFilePath(name);
    if (!existsSync(filepath)) {
      throw new Error(`Resource "${name}" not found.`);
    }
    unlinkSync(filepath);
  }

  /** For reading raw content (e.g. for editing) */
  readRaw(name: string): string {
    const filepath = this.getFilePath(name);
    if (!existsSync(filepath)) {
      throw new Error(`Resource not found: "${name}".`);
    }
    return readFileSync(filepath, "utf-8");
  }
}

/**
 * Shared logic for Markdown with YAML frontmatter.
 */
export function parseMarkdownWithFrontmatter<T extends Resource>(raw: string, filepath: string): T {
  if (!raw.startsWith("---")) {
    const name = basename(filepath).replace(/\.[^/.]+$/, "");
    const prompt = raw.trim();
    if (!prompt) throw new Error(`File is empty: ${filepath}`);
    return { name, prompt } as T;
  }

  const endIdx = raw.indexOf("\n---", 3);
  if (endIdx === -1) {
    throw new Error(`Invalid file: unclosed frontmatter in ${filepath}`);
  }

  const frontmatterRaw = raw.slice(3, endIdx).trim();
  const body = raw.slice(endIdx + 4).trim();

  let parsed: unknown;
  try {
    parsed = parse(frontmatterRaw);
  } catch {
    throw new Error(`Failed to parse frontmatter: ${filepath}`);
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid frontmatter: ${filepath}`);
  }

  const p = parsed as Record<string, unknown>;
  if (typeof p.name !== "string") {
    throw new Error(`Frontmatter must have a string "name" field: ${filepath}`);
  }

  if (!body) {
    throw new Error(`File has no prompt body: ${filepath}`);
  }

  return {
    ...p,
    name: p.name,
    prompt: body,
  } as T;
}

export function serializeMarkdownWithFrontmatter(item: Resource): string {
  const { prompt, ...metadata } = item;
  const frontmatter = stringify(metadata).trim();
  return `---\n${frontmatter}\n---\n\n${prompt.trim()}\n`;
}
