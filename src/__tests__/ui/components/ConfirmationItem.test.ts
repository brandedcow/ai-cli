import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ConfirmationItem, ConfirmationRecord } from "../../../ui/components/ConfirmationItem.js";

describe("ConfirmationItem", () => {
  it("renders an approved action", () => {
    const record: ConfirmationRecord = {
      name: "shell_exec",
      input: { command: "test-tool", key: "value" },
      action: "approve",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("test-tool");
    expect(frame).toContain("[ALLOWED]");
  });

  it("renders a trusted action", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { key: "value" },
      action: "trust",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("[TRUSTED]");
  });

  it("renders a declined action", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { key: "value" },
      action: "decline",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("[DECLINED]");
  });

  it("renders a blocked action", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { key: "value" },
      action: "block",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("[BLOCKED]");
  });

  it("truncates long input", () => {
    const record: ConfirmationRecord = {
      name: "shell_exec",
      input: { command: "a".repeat(500) },
      action: "approve",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("…");
    expect(frame).toBeDefined();
    expect(frame!.length).toBeLessThan(200);
  });
});
