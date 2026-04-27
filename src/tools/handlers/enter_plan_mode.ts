import type { ToolProvider, ToolContext, ToolInput, ToolResult } from "../types.js";

export const enterPlanModeTool: ToolProvider = {
  definition: {
    name: "enter_plan_mode",
    description: "Switch to plan mode. In plan mode, file-write tools are disabled and the assistant produces a detailed implementation plan instead of executing changes.",
    input_schema: {
      type: "object",
      properties: {},
    },
  },
  label(_input: ToolInput): string {
    return "enter plan mode";
  },
  async execute(context: ToolContext, _input: ToolInput): Promise<ToolResult> {
    context.onEnterPlanMode?.();
    return { content: "Plan mode activated. File-write tools are now disabled. Provide a detailed step-by-step implementation plan." };
  },
};
