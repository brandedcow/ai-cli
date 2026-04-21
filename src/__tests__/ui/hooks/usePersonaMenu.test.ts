import { describe, it, expect } from "vitest";
import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { render } from "ink-testing-library";
import { usePersonaMenu, type PersonaMenuItem } from "../../../ui/hooks/usePersonaMenu.js";

const ALL_ITEMS: PersonaMenuItem[] = [
  { name: "concise", description: "Ultra-brief responses" },
  { name: "expert", description: "Senior engineer tone" },
  { name: "socratic" },
];

const DOWN = "\u001B[B";
const UP = "\u001B[A";
const ESC = "\u001B";
const DEL = "\u007F";

const tick = (ms = 30) => new Promise<void>((r) => setTimeout(r, ms));

/** Harness: starts with a given inputValue, keys drive the menu, chars append to input */
function makeHarness(initial: string, items: PersonaMenuItem[] = ALL_ITEMS) {
  function Harness() {
    const [inputValue, setInputValue] = useState(initial);
    const menu = usePersonaMenu(inputValue, items);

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

describe("usePersonaMenu", () => {
  it("is closed when input does not match /persona <subcommand> pattern", () => {
    const { lastFrame } = makeHarness("/help");
    expect(getState(lastFrame).isOpen).toBe(false);
    expect(getState(lastFrame).names).toHaveLength(0);
  });

  it("is closed when input is /persona without trailing space", () => {
    const { lastFrame } = makeHarness("/persona");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("is closed when input is only '/persona '  (subcommand tier handles this)", () => {
    const { lastFrame } = makeHarness("/persona ");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("is closed when input is '/persona use' without trailing space", () => {
    const { lastFrame } = makeHarness("/persona use");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("opens with all items when input is '/persona use '", () => {
    const { lastFrame } = makeHarness("/persona use ");
    expect(getState(lastFrame).isOpen).toBe(true);
    expect(getState(lastFrame).names).toHaveLength(3);
  });

  it("opens with all items when input is '/persona edit '", () => {
    const { lastFrame } = makeHarness("/persona edit ");
    expect(getState(lastFrame).isOpen).toBe(true);
    expect(getState(lastFrame).names).toHaveLength(3);
  });

  it("opens with all items when input is '/persona remove '", () => {
    const { lastFrame } = makeHarness("/persona remove ");
    expect(getState(lastFrame).isOpen).toBe(true);
    expect(getState(lastFrame).names).toHaveLength(3);
  });

  it("does NOT open for '/persona add ' (add has no name completion)", () => {
    const { lastFrame } = makeHarness("/persona add ");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("filters by partial name prefix", () => {
    const { lastFrame } = makeHarness("/persona use co");
    const state = getState(lastFrame);
    expect(state.isOpen).toBe(true);
    expect(state.names).toEqual(["concise"]);
  });

  it("is case-insensitive", () => {
    const { lastFrame } = makeHarness("/persona edit EX");
    expect(getState(lastFrame).names).toEqual(["expert"]);
  });

  it("is closed when no names match", () => {
    const { lastFrame } = makeHarness("/persona use xyz");
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("getSelectedName returns first item by default", () => {
    const { lastFrame } = makeHarness("/persona use ");
    expect(getState(lastFrame).picked).toBe("concise");
  });

  it("moveDown advances selection", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    stdin.write(DOWN);
    await tick();
    expect(getState(lastFrame).picked).toBe("expert");
  });

  it("moveUp clamps at 0", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    stdin.write(UP);
    await tick();
    expect(getState(lastFrame).picked).toBe("concise");
  });

  it("moveDown clamps at last item", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    for (let i = 0; i < 10; i++) {
      stdin.write(DOWN);
      await tick();
    }
    expect(getState(lastFrame).picked).toBe("socratic");
  });

  it("ESC closes menu", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    expect(getState(lastFrame).isOpen).toBe(true);
    stdin.write(ESC);
    await tick();
    expect(getState(lastFrame).isOpen).toBe(false);
  });

  it("typing a char re-opens after ESC", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    stdin.write(ESC);
    await tick();
    expect(getState(lastFrame).isOpen).toBe(false);
    stdin.write("c"); // inputValue becomes "/persona use c"
    await tick();
    expect(getState(lastFrame).isOpen).toBe(true);
  });

  it("backspace past the space closes menu", async () => {
    const { lastFrame, stdin } = makeHarness("/persona use ");
    stdin.write(DEL);
    await tick();
    // "/persona use" → no trailing space → partialArg is null → isOpen false
    expect(getState(lastFrame).isOpen).toBe(false);
  });
});
