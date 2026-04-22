import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { OutputPanel } from "../../../ui/components/OutputPanel.js";

describe("OutputPanel", () => {
  it("renders title and content", () => {
    const onClose = vi.fn();
    const { lastFrame } = render(
      React.createElement(OutputPanel, {
        title: "Test Title",
        content: "Line 1\nLine 2",
        onClose,
      })
    );

    const frame = lastFrame();
    expect(frame).toContain("Test Title");
    expect(frame).toContain("Line 1");
    expect(frame).toContain("Line 2");
    expect(frame).toContain("ESC or Ctrl+O to close");
  });

  it("calls onClose when Escape is pressed", async () => {
    const onClose = vi.fn();
    const { stdin } = render(
      React.createElement(OutputPanel, {
        title: "Test Title",
        content: "Content",
        onClose,
      })
    );

    // Press Escape
    stdin.write("\u001b");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onClose).toHaveBeenCalled();
  });

  it("calls onClose when Ctrl+O is pressed", async () => {
    const onClose = vi.fn();
    const { stdin } = render(
      React.createElement(OutputPanel, {
        title: "Test Title",
        content: "Content",
        onClose,
      })
    );

    // Press Ctrl+O (char code 15)
    stdin.write("\u000f");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onClose).toHaveBeenCalled();
  });
});
