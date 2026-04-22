import { describe, it, expect } from "vitest";
import { extractPersonaFromLLMOutput } from "../../core/persona.js";

describe("extractPersonaFromLLMOutput", () => {
  it("returns null when no <persona> block present", () => {
    expect(extractPersonaFromLLMOutput("Here is my question: What role?")).toBeNull();
    expect(extractPersonaFromLLMOutput("")).toBeNull();
    expect(extractPersonaFromLLMOutput("name: foo\nprompt: bar")).toBeNull();
  });

  it("parses a valid <persona> block", () => {
    const text = `Here's your persona:\n\n<persona>\nname: expert\nversion: 1\ndescription: "A Go expert"\nprompt: |\n  You are a senior Go engineer.\n</persona>`;
    const result = extractPersonaFromLLMOutput(text);
    expect(result).not.toBeNull();
    expect(result?.persona.name).toBe("expert");
    expect(result?.persona.description).toBe("A Go expert");
    expect(result?.persona.prompt).toContain("senior Go engineer");
    expect(result?.raw).toContain("name: expert");
  });

  it("throws on invalid YAML inside block", () => {
    const text = `<persona>\nnot: valid: yaml: here:\n  broken:\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow();
  });

  it("throws on YAML missing required 'name' field", () => {
    const text = `<persona>\ndescription: "missing name"\nprompt: |\n  Some prompt.\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow(/name/i);
  });

  it("throws on YAML missing required 'prompt' field", () => {
    const text = `<persona>\nname: test\ndescription: "missing prompt"\n</persona>`;
    expect(() => extractPersonaFromLLMOutput(text)).toThrow(/prompt/i);
  });

  it("handles multi-line prompt field correctly", () => {
    const text = [
      "<persona>",
      "name: terse",
      "version: 1",
      'description: "Terse assistant"',
      "prompt: |",
      "  Line one.",
      "  Line two.",
      "  Line three.",
      "</persona>",
    ].join("\n");
    const result = extractPersonaFromLLMOutput(text);
    expect(result?.persona.prompt).toContain("Line one");
    expect(result?.persona.prompt).toContain("Line three");
  });
});
