import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { InfoBar } from "../../../ui/components/InfoBar.js";
import type { ContextUsage } from "../../../core/context.js";

function makeUsage(totalPct = 5): ContextUsage {
  return {
    segments: [],
    history: { name: "history", key: "history", enabled: true, chars: 0, tokens: 0, pct: 0 },
    totalTokens: Math.round(totalPct * 2000),
    contextWindow: 200_000,
    totalPct,
  };
}

describe("InfoBar", () => {
  it("shows model name", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, {
        model: "claude-opus-4-6",
        usage: makeUsage(),
      })
    );
    expect(lastFrame()).toContain("claude-opus-4-6");
  });

  it("shows persona name when provided", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, {
        model: "any",
        persona: "engineer",
        usage: makeUsage(),
      })
    );
    expect(lastFrame()).toContain("engineer");
  });

  it("does not show persona name when no persona provided", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, {
        model: "any",
        usage: makeUsage(),
      })
    );
    // Only the model name should appear, no " │ <persona>" separator
    expect(lastFrame()).not.toContain("engineer");
  });

  it("shows usage percentage", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, {
        model: "any",
        usage: makeUsage(12.5),
      })
    );
    expect(lastFrame()).toContain("12.5%");
  });
});
