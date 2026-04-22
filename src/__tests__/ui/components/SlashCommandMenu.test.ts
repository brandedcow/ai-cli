import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { SlashCommandMenu } from "../../../ui/components/SlashCommandMenu.js";
import { ALL_COMMANDS } from "../../../core/commands.js";

describe("SlashCommandMenu", () => {
  it("renders a list of commands", () => {
    const { lastFrame } = render(
      React.createElement(SlashCommandMenu, {
        commands: ALL_COMMANDS.slice(0, 3),
        selectedIndex: 0,
      })
    );
    const frame = lastFrame();
    expect(frame).toContain("› /" + ALL_COMMANDS[0].name);
    expect(frame).toContain("/" + ALL_COMMANDS[1].name);
    expect(frame).toContain("/" + ALL_COMMANDS[2].name);
  });

  it("returns null when no commands", () => {
    const { lastFrame } = render(
      React.createElement(SlashCommandMenu, {
        commands: [],
        selectedIndex: 0,
      })
    );
    expect(lastFrame()).toBe("");
  });

  it("highlights the selected index", () => {
    const { lastFrame } = render(
      React.createElement(SlashCommandMenu, {
        commands: ALL_COMMANDS.slice(0, 3),
        selectedIndex: 1,
      })
    );
    const frame = lastFrame();
    expect(frame).toContain("  /" + ALL_COMMANDS[0].name);
    expect(frame).toContain("› /" + ALL_COMMANDS[1].name);
  });

  it("shows 'more' indicator when exceeding MAX_VISIBLE", () => {
    const manyCommands = Array.from({ length: 15 }, (_, i) => ({
      name: `cmd${i}`,
      description: `desc${i}`,
      run: () => {},
    }));

    const { lastFrame } = render(
      React.createElement(SlashCommandMenu, {
        commands: manyCommands,
        selectedIndex: 0,
      })
    );
    expect(lastFrame()).toContain("7 more...");
  });

  it("scrolls the window when selectedIndex is beyond MAX_VISIBLE", () => {
    const manyCommands = Array.from({ length: 15 }, (_, i) => ({
      name: `cmd${i}`,
      description: `desc${i}`,
      run: () => {},
    }));

    const { lastFrame } = render(
      React.createElement(SlashCommandMenu, {
        commands: manyCommands,
        selectedIndex: 10,
      })
    );
    const frame = lastFrame();
    expect(frame).not.toContain("/cmd0");
    expect(frame).toContain("› /cmd10");
  });
});
