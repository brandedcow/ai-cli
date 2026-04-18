import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ConfirmBar } from "../../ui/ConfirmBar.js";

describe("ConfirmBar", () => {
  it("renders tool name and all options", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: { command: "ls" },
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("shell_exec");
    expect(lastFrame()).toContain("Allow");
    expect(lastFrame()).toContain("Discuss");
    expect(lastFrame()).toContain("Decline");
  });

  it("shows cursor on first option by default", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: {},
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("❯ Allow");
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
        input: { cmd: "z".repeat(200) },
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("…");
  });
});
