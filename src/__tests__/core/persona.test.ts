import { describe, it, expect } from "vitest";
import { extractPersonaFromLLMOutput } from "../../core/persona.js";

describe("extractPersonaFromLLMOutput", () => {
  it("returns null when no <persona> block present", () => {
    expect(extractPersonaFromLLMOutput("Here is my question: What role?")).toBeNull();
    expect(extractPersonaFromLLMOutput("")).toBeNull();
    expect(extractPersonaFromLLMOutput("name: foo\nprompt: bar")).toBeNull();
  });

  it("parses a valid <persona> block in markdown format", () => {
    const text = `Here's your persona:\n\n<persona>\n---\nname: expert\ndescription: "A Go expert"\n---\n\nYou are a senior Go engineer.\n</persona>`;
    const result = extractPersonaFromLLMOutput(text);
    expect(result).not.toBeNull();
    expect(result?.persona.name).toBe("expert");
    expect(result?.persona.description).toBe("A Go expert");
    expect(result?.persona.prompt).toContain("senior Go engineer");
  });

  it("throws on invalid YAML frontmatter inside block", () => {
    const text = `<persona>\n---\nnot: valid: yaml: here:\n---\n\nBody\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow();
  });

  it("throws on missing required 'name' field in frontmatter", () => {
    const text = `<persona>\n---\ndescription: "missing name"\n---\n\nSome prompt.\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow(/name/i);
  });

  it("throws on missing body", () => {
    const text = `<persona>\n---\nname: test\ndescription: "missing body"\n---\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow(/body/i);
  });

  it("handles multi-line body correctly", () => {
    const text = [
      "<persona>",
      "---",
      "name: terse",
      'description: "Terse assistant"',
      "---",
      "",
      "Line one.",
      "Line two.",
      "Line three.",
      "</persona>",
    ].join("\n");
    const result = extractPersonaFromLLMOutput(text);
    expect(result?.persona.prompt).toContain("Line one");
    expect(result?.persona.prompt).toContain("Line three");
  });
});
