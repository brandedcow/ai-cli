import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ActionBar } from "../../../ui/components/ActionBar.js";

describe("ActionBar", () => {
  const defaultProps = {
    pendingConfirm: null,
    onConfirm: vi.fn(),
    inputValue: "",
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    isLoading: false,
  };

  it("renders InputBar when no pending confirm", () => {
    const { lastFrame } = render(React.createElement(ActionBar, defaultProps));
    expect(lastFrame()).toContain("›");
  });

  it("renders FileWriteConfirmBar for file_manager write", () => {
    const props = {
      ...defaultProps,
      pendingConfirm: {
        name: "file_manager",
        input: { operation: "write", path: "test.txt", content: "hello" },
      },
    };
    const { lastFrame } = render(React.createElement(ActionBar, props));
    expect(lastFrame()).toContain("file_manager write");
    expect(lastFrame()).toContain("test.txt");
  });

  it("renders ConfirmBar for other tools", () => {
    const props = {
      ...defaultProps,
      pendingConfirm: {
        name: "shell_exec",
        input: { command: "ls" },
      },
    };
    const { lastFrame } = render(React.createElement(ActionBar, props));
    expect(lastFrame()).toContain("ls");
    expect(lastFrame()).toContain("Allow");
  });

  it("passes isLoading to InputBar", () => {
    const { lastFrame } = render(React.createElement(ActionBar, { ...defaultProps, isLoading: true }));
    expect(lastFrame()).toContain("waiting...");
  });
});
