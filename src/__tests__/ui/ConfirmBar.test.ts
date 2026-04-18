import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ConfirmBar } from "../../ui/ConfirmBar.js";

describe("ConfirmBar", () => {
  it("renders tool name and [y/N] prompt", () => {
    const { lastFrame } = render(
      React.createElement(ConfirmBar, {
        name: "shell_exec",
        input: { command: "ls" },
        onConfirm: vi.fn(),
      })
    );
    expect(lastFrame()).toContain("shell_exec");
    expect(lastFrame()).toContain("[y/N]");
  });

  it("calls onConfirm(true) on 'y'", () => {
    const onConfirm = vi.fn();
    const { stdin } = render(
      React.createElement(ConfirmBar, { name: "shell_exec", input: {}, onConfirm })
    );
    stdin.write("y");
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("calls onConfirm(true) on 'Y'", () => {
    const onConfirm = vi.fn();
    const { stdin } = render(
      React.createElement(ConfirmBar, { name: "shell_exec", input: {}, onConfirm })
    );
    stdin.write("Y");
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("calls onConfirm(false) on 'n'", () => {
    const onConfirm = vi.fn();
    const { stdin } = render(
      React.createElement(ConfirmBar, { name: "shell_exec", input: {}, onConfirm })
    );
    stdin.write("n");
    expect(onConfirm).toHaveBeenCalledWith(false);
  });

  it("calls onConfirm(false) on 'N'", () => {
    const onConfirm = vi.fn();
    const { stdin } = render(
      React.createElement(ConfirmBar, { name: "shell_exec", input: {}, onConfirm })
    );
    stdin.write("N");
    expect(onConfirm).toHaveBeenCalledWith(false);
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
