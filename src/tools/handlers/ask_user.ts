import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const askUserTool: ToolProvider = {
  definition: {
    name: "ask_user",
    description: "Ask the user a question and receive their typed answer as the tool result before continuing. In the confirmation dialog, select Allow and type your answer in the note field (Tab to open), then press Enter.",
    input_schema: {
      type: "object",
      properties: {
        question: { type: "string", description: "The question to ask the user" },
      },
      required: ["question"],
    },
  },
  label(input: ToolInput): string {
    return `ask: ${input.question}`;
  },
  async execute(_context: ToolContext, _input: ToolInput): Promise<ToolResult> {
    // Handled by runner.ts: when action === "allow" with text, the text IS the result.
    // This path is only reached outside the normal runner flow.
    return { content: "[ask_user: no response received]", isError: true };
  },
};
