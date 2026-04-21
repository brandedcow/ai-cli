import { describe, it, expect } from "vitest";
import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { render } from "ink-testing-library";
import { usePersonaSubcommandMenu } from "../../../ui/hooks/usePersonaSubcommandMenu.js";

const DOWN = "\u001B[B";
const UP = "\u001B[A";
const ESC = "\u001B";
const DEL = "\u007F";

const tick = (ms = 30) => new Promise<void>((r) => setTimeout(r, ms));

function makeHarness(initial: string) {
  function Harness() {
    const [inputValue, setInputValue] = useState(initial);
    const menu = usePersonaSubcommandMenu(inputValue);

    useInput((char, key) => {
      if (key.upArrow) {
        menu.moveUp();
      } else if (key.downArrow) {
        menu.moveDown(menu.filteredItems.length);
      } else if (key.escape) {
        menu.close();
      } else if (key.backspace || key.delete) {
        setInputValue((v) => v.slice(0, -1));
      } else if (char) {
        setInputValue((v) => v + char);
      }
    });

    return React.createElement(
      Box,
      { flexDirection: "column" },
      React.createElement(Text, null, `isOpen:${menu.isOpen}`),
      React.createElement(Text, null, `selected:${menu.selectedIndex}`),
      React.createElement(Text, null, `names:${menu.filteredItems.map((i) => i.name).join(",")}`),
      React.createElement(Text, null, `picked:${menu.getSelectedName() ?? "none"}`),
    );
  }
  return render(React.createElement(Harness));
}

function getState(lastFrame: () => string | undefined) {
  const frame = lastFrame() ?? "";
  const get = (key: string) => frame.match(new RegExp(`${key}:([^\n]*)`))?.[1]?.trim() ?? "";
  return {
    isOpen: get("isOpen") === "true",
    selected: Number(get("selected")),
    names: get("names").split(",").filter(Boolean),
    picked: get("picked"),
  };
}

describe("usePersonaSubcommandMenu", () => {
  it("is closed when input does not start with /persona", () => {
    const { lastFrame } = makeHarness("/help");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("is closed when input is /persona without trailing space", () => {
    const { lastFrame } = makeHarness("/persona");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("opens with all 4 items when input is '/persona '", () => {
    const { lastFrame } = makeHarness("/persona ");
    const state = getState(lastFrame);
    expect(state.isOpen).toBe(true);
    expect(state.names).toEqual(["add", "use", "edit", "remove"]);
  });

  it("filters by partial subcommand prefix", () => {
    const { lastFrame } = makeHarness("/persona u");
    const state = getState(lastFrame);
    expect(state.isOpen).toBe(true);
    expect(state.names).toEqual(["use"]);
  });

  it("is case-insensitive", () => {
    const { lastFrame } = makeHarness("/persona RE");
    expect(getState(lastFrame).names).toEqual(["remove"]);
  });

  it("is closed when no subcommand names match", () => {
    const { lastFrame } = makeHarness("/persona xyz");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("is closed when there is a second space (name tier takes over)", () => {
    const { lastFrame } = makeHarness("/persona use ");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("getSelectedName returns first item by default", () => {
    const { lastFrame } = makeHarness("/persona ");
    expect(getState(lastFrame).picked).toBe("add");
  });

  it("moveDown advances selection", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    stdin.write(DOWN);
    await tick();
    expect(getState(lastFrame).picked).toBe("use");
  });

  it("moveUp clamps at 0", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    stdin.write(UP);
    await tick();
    expect(getState(lastFrame).picked).toBe("add");
  });

  it("moveDown clamps at last item", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    for (let i = 0; i < 10; i++) {
      stdin.write(DOWN);
      await tick();
    }
    expect(getState(lastFrame).picked).toBe("remove");
  });

  it("ESC closes menu", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    expect(getState(lastFrame).isOpen).toBe(true);
    stdin.write(ESC);
    await tick();
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("typing a char re-opens after ESC", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    stdin.write(ESC);
    await tick();
    expect(getState(lastFrame).isOpen).toBe(false);
    stdin.write("a"); // inputValue becomes "/persona a"
    await tick();
    expect(getState(lastFrame).isOpen).toBe(true);
  });

  it("backspace past the space closes menu", async () => {
    const { lastFrame, stdin } = makeHarness("/persona ");
    stdin.write(DEL);
    await tick();
    expect(getState(lastFrame).isOpen).toBe(false);
  });
});
