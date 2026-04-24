import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { ContextMenu } from "../../../ui/components/ContextMenu.js";
import type { ContextUsage } from "../../../core/context.js";

function makeUsage(overrides: Partial<ContextUsage> = {}): ContextUsage {
  return {
    segments: [
      { name: "CLAUDE.md", key: "claudeMd", enabled: true,  chars: 4000, tokens: 1000, pct: 0.5 },
      { name: "persona",   key: "persona",  enabled: true,  chars: 800,  tokens: 200,  pct: 0.1 },
      { name: "tools",     key: "tools",    enabled: false, chars: 600,  tokens: 150,  pct: 0.075 },
    ],
    history: { name: "history", key: "history", enabled: true, chars: 80_000, tokens: 20_000, pct: 10 },
    totalTokens: 21_350,
    contextWindow: 200_000,
    totalPct: 10.675,
    ...overrides,
  };
}

describe("ContextMenu", () => {
  it("renders total usage percentage", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    expect(lastFrame()).toContain("10.7%");
  });

  it("renders all three segment names", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("CLAUDE.md");
    expect(frame).toContain("persona");
    expect(frame).toContain("tools");
  });

  it("shows [ON] for enabled segment and [OFF] for disabled", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("[ON");
    expect(frame).toContain("[OFF]");
  });

  it("shows history row", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    expect(lastFrame()).toContain("history");
  });

  it("shows trim action row", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    expect(lastFrame()).toContain("trim history");
  });

  it("shows trim input prompt when trimInputActive is true", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 3,
        trimInputActive: true,
        trimInputValue: "20",
      })
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("20");
    expect(frame).toContain("trim history to last");
  });

  it("highlights selected row with cursor", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 1,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    expect(lastFrame()).toContain(">");
  });

  it("shows key hint footer", () => {
    const { lastFrame } = render(
      React.createElement(ContextMenu, {
        usage: makeUsage(),
        selectedIndex: 0,
        trimInputActive: false,
        trimInputValue: "",
      })
    );
    expect(lastFrame()).toContain("esc close");
  });
});
