import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ConfirmationItem, ConfirmationRecord } from "../../ui/ConfirmationItem.js";

describe("ConfirmationItem", () => {
  it("renders an allowed action", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { key: "value" },
      action: "allow",
      text: "Additional info",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("test-tool");
    expect(frame).toContain('{"key":"value"}');
    expect(frame).toContain("[ALLOWED]");
    expect(frame).toContain("Additional info");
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

  it("renders a discussed action", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { key: "value" },
      action: "discuss",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("[DISCUSSED]");
  });

  it("truncates long input", () => {
    const record: ConfirmationRecord = {
      name: "test-tool",
      input: { long: "a".repeat(100) },
      action: "allow",
    };

    const { lastFrame } = render(React.createElement(ConfirmationItem, { record }));
    const frame = lastFrame();

    expect(frame).toContain("…");
    expect(frame.length).toBeLessThan(200); // Should be reasonably short
  });
});
