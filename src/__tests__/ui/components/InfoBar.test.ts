import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { InfoBar } from "../../../ui/components/InfoBar.js";

describe("InfoBar", () => {
  it("shows model name", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, { model: "claude-opus-4-6", provider: "anthropic" })
    );
    expect(lastFrame()).toContain("claude-opus-4-6");
  });

  it("shows provider name", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, { model: "gemma4:26b", provider: "ollama" })
    );
    expect(lastFrame()).toContain("ollama");
  });

  it("shows 'ai-cli' label", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, { model: "any", provider: "anthropic" })
    );
    expect(lastFrame()).toContain("ai-cli");
  });

  it("shows non-ollama provider", () => {
    const { lastFrame } = render(
      React.createElement(InfoBar, { model: "any", provider: "anthropic" })
    );
    expect(lastFrame()).toContain("anthropic");
  });
});
