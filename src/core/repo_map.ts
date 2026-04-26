import Parser from "tree-sitter";
import TreeSitterTS from "tree-sitter-typescript";
import TreeSitterJS from "tree-sitter-javascript";
import { readFileSync } from "fs";
import { join } from "path";
import { scanFiles, inferLanguage } from "../utils/files.js";

const { typescript: tsGrammar, tsx: tsxGrammar } = TreeSitterTS as unknown as {
  typescript: object;
  tsx: object;
};
const jsGrammar = TreeSitterJS as unknown as object;

const SUPPORTED_LANGS = new Set(["typescript", "tsx", "javascript", "jsx"]);

function grammarForLang(lang: string): object | null {
  if (lang === "typescript") return tsGrammar;
  if (lang === "tsx") return tsxGrammar;
  if (lang === "javascript" || lang === "jsx") return jsGrammar;
  return null;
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
  const sections: string[] = [];
  const maxChars = maxTokens * 4;
  let totalChars = "## Repository Map\n".length;

  for (const file of files) {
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

    const block = `${file.relativePath}\n${sigs.join("\n")}\n`;
    if (totalChars + block.length > maxChars) break;
    totalChars += block.length;
    sections.push(block);
  }

  if (sections.length === 0) return "";
  return `## Repository Map\n${sections.join("")}`;
}
