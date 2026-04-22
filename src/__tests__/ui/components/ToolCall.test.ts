import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ToolCall } from "../../../ui/components/ToolCall.js";

describe("ToolCall", () => {
  it("shows 🟢 for success", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: { command: "ls" }, result: "file.txt", status: "success" },
      })
    );
    expect(lastFrame()).toContain("🟢");
    expect(lastFrame()).toContain("ls");
  });

  it("shows ❌ for denied", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: {}, result: "[tool execution denied by user]", status: "denied" },
      })
    );
    expect(lastFrame()).toContain("❌");
  });

  it("shows 🔴 for error", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: {}, result: "command not found", status: "error" },
      })
    );
    expect(lastFrame()).toContain("🔴");
  });

  it("shows ⚙ for undefined status", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: {}, result: "..." },
      })
    );
    expect(lastFrame()).toContain("⚙");
  });

  it("truncates long input at 100 chars", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: { command: "x".repeat(500) }, result: "ok", status: "success" },
      })
    );
    expect(lastFrame()).toContain("…");
  });

  it("truncates long result at 200 chars", () => {
    const { lastFrame } = render(
      React.createElement(ToolCall, {
        record: { name: "shell_exec", input: {}, result: "y".repeat(300), status: "success" },
      })
    );
    expect(lastFrame()).toContain("…");
  });
});
