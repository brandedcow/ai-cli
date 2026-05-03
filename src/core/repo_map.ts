import Parser from "tree-sitter";
import TreeSitterTS from "tree-sitter-typescript";
import TreeSitterJS from "tree-sitter-javascript";
import { readFileSync } from "fs";
import { join, dirname, resolve, relative, extname } from "path";
import { scanFiles, inferLanguage } from "../utils/files.js";
import type { FileEntry } from "../utils/files.js";

const { typescript: tsGrammar, tsx: tsxGrammar } = TreeSitterTS as unknown as {
  typescript: object;
  tsx: object;
};
const jsGrammar = TreeSitterJS as unknown as object;

const SUPPORTED_LANGS = new Set(["ts", "tsx", "js", "jsx"]);

function grammarForLang(lang: string): object | null {
  if (lang === "ts") return tsGrammar;
  if (lang === "tsx") return tsxGrammar;
  if (lang === "js" || lang === "jsx") return jsGrammar;
  return null;
}

function stripExt(p: string): string {
  const ext = extname(p);
  return ext ? p.slice(0, -ext.length) : p;
}

function extractImports(
  source: string,
  parser: Parser,
  grammar: object
): string[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tree-sitter grammar type is opaque, no public type available
  parser.setLanguage(grammar as any);
  const tree = parser.parse(source);
  const specifiers: string[] = [];
  for (const node of tree.rootNode.children) {
    if (node.type !== "import_statement") continue;
    const src = node.childForFieldName("source");
    if (!src) continue;
    const spec = src.text.slice(1, -1); // strip surrounding quotes
    if (spec.startsWith("./") || spec.startsWith("../")) {
      specifiers.push(spec);
    }
  }
  return specifiers;
}

function buildCentralityMap(
  cwd: string,
  files: FileEntry[],
  parser: Parser
): Map<string, number> {
  // Build lookup: stripped-ext relativePath → original relativePath
  const knownPaths = new Map<string, string>();
  for (const f of files) {
    knownPaths.set(stripExt(f.relativePath), f.relativePath);
  }

  const counts = new Map<string, number>();

  for (const file of files) {
    const grammar = grammarForLang(inferLanguage(file.relativePath));
    if (!grammar) continue;

    let source: string;
    try {
      source = readFileSync(join(cwd, file.relativePath), "utf8");
    } catch {
      continue;
    }

    let specifiers: string[];
    try {
      specifiers = extractImports(source, parser, grammar);
    } catch {
      continue;
    }

    const absImportingDir = dirname(resolve(cwd, file.relativePath));
    for (const spec of specifiers) {
      const absTarget = resolve(absImportingDir, spec);
      const relTarget = relative(cwd, absTarget);
      const canonical = knownPaths.get(stripExt(relTarget));
      if (canonical) {
        counts.set(canonical, (counts.get(canonical) ?? 0) + 1);
      }
    }
  }

  return counts;
}

function extractParamNames(paramsNode: Parser.SyntaxNode): string {
  const names: string[] = [];
  for (const child of paramsNode.children) {
    if (child.type === "identifier") {
      names.push(child.text);
    } else if (
      child.type === "required_parameter" ||
      child.type === "optional_parameter" ||
      child.type === "rest_parameter"
    ) {
      const ident = child.children.find((c) => c.type === "identifier");
      if (ident) names.push(ident.text);
    }
  }
  return `(${names.join(", ")})`;
}

function extractFileSignatures(
  source: string,
  parser: Parser,
  grammar: object
): string[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tree-sitter grammar type is opaque, no public type available
  parser.setLanguage(grammar as any);
  const tree = parser.parse(source);
  const lines: string[] = [];

  for (const node of tree.rootNode.children) {
    if (node.type !== "export_statement") continue;

    const decl = node.childForFieldName("declaration");
    if (!decl) continue;

    if (decl.type === "function_declaration") {
      const name = decl.childForFieldName("name")?.text ?? "?";
      const params = decl.childForFieldName("parameters");
      lines.push(`  export function ${name}${params ? extractParamNames(params) : "()"}`);
    } else if (decl.type === "class_declaration") {
      const name = decl.childForFieldName("name")?.text ?? "?";
      lines.push(`  export class ${name}`);
      const body = decl.children.find((c) => c.type === "class_body");
      if (body) {
        for (const member of body.children) {
          if (member.type !== "method_definition") continue;
          const isPrivate = member.children.some(
            (c) => c.type === "accessibility_modifier" && c.text === "private"
          );
          if (isPrivate) continue;
          const methodName = member.childForFieldName("name")?.text;
          if (!methodName || methodName === "constructor") continue;
          const params = member.childForFieldName("parameters");
          lines.push(`    ${methodName}${params ? extractParamNames(params) : "()"}`);
        }
      }
    } else if (
      decl.type === "interface_declaration" ||
      decl.type === "type_alias_declaration"
    ) {
      const name = decl.childForFieldName("name")?.text ?? "?";
      const keyword = decl.type === "interface_declaration" ? "interface" : "type";
      lines.push(`  export ${keyword} ${name}`);
    } else if (decl.type === "lexical_declaration") {
      // export const foo = ...
      for (const child of decl.children) {
        if (child.type !== "variable_declarator") continue;
        const name = child.childForFieldName("name")?.text;
        const value = child.childForFieldName("value");
        if (!name) continue;
        if (value?.type === "arrow_function" || value?.type === "function") {
          const params = value.childForFieldName("parameters") ?? value.childForFieldName("parameter");
          lines.push(`  export const ${name}${params ? extractParamNames(params) : "()"}`);
        } else {
          lines.push(`  export const ${name}`);
        }
      }
    }
  }

  return lines;
}

export function buildRepoMap(cwd: string, maxTokens = 2000): string {
  const files = scanFiles(cwd).filter((f) =>
    SUPPORTED_LANGS.has(inferLanguage(f.relativePath))
  );

  const parser = new Parser();

  // Pass 1: build import in-degree map
  const centralityMap = buildCentralityMap(cwd, files, parser);

  // Pass 2: sort by centrality descending, render within token budget
  const sorted = [...files].sort(
    (a, b) =>
      (centralityMap.get(b.relativePath) ?? 0) -
      (centralityMap.get(a.relativePath) ?? 0)
  );

  const sections: string[] = [];
  const maxChars = maxTokens * 4;
  let totalChars = "## Repository Map\n".length;

  for (const file of sorted) {
    const grammar = grammarForLang(inferLanguage(file.relativePath));
    if (!grammar) continue;

    let source: string;
    try {
      source = readFileSync(join(cwd, file.relativePath), "utf8");
    } catch {
      continue;
    }

    let sigs: string[];
    try {
      sigs = extractFileSignatures(source, parser, grammar);
    } catch {
      continue;
    }

    if (sigs.length === 0) continue;

    const count = centralityMap.get(file.relativePath) ?? 0;
    const annotation = count > 0 ? `  [${count} imports]` : "";
    const block = `${file.relativePath}${annotation}\n${sigs.join("\n")}\n`;
    if (totalChars + block.length > maxChars) break;
    totalChars += block.length;
    sections.push(block);
  }

  if (sections.length === 0) return "";
  return `## Repository Map\n${sections.join("")}`;
}
