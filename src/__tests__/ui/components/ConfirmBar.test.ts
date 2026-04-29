import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ConfirmBar } from "../../../ui/components/ConfirmBar.js";

describe("ConfirmBar", () => {
  it("renders tool name and all options", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: { command: "ls" },
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("ls");
    expect(lastFrame()).toContain("Allow once");
    expect(lastFrame()).toContain("Allow for this session");
  });

  it("shows cursor on first option by default", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: {},
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("❯ [1] Allow");
  });

  it("does not call onConfirm before selection", () => {
    const onConfirm = vi.fn();
    render(React.createElement(ConfirmBar, { name: "shell_exec", input: {}, onConfirm }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("truncates long input in prompt", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: { command: "z".repeat(500) },
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("…");
  });
});
