import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Text, useInput } from "ink";
import { useContextMenu } from "../../../ui/hooks/useContextMenu.js";

const DOWN = "\u001B[B";
const UP   = "\u001B[A";

function makeHarness() {
  function Harness() {
    const menu = useContextMenu();
    // Expose state as text; use single-char commands to drive the hook
    useInput((char, key) => {
      if (char === "o") menu.open();
      if (char === "x") menu.close();
      if (key.upArrow)   menu.moveUp();
      if (key.downArrow) menu.moveDown(4);
    });
    return React.createElement(
      Text,
      null,
      `${menu.isOpen ? "open" : "closed"}:${menu.selectedIndex}`
    );
  }
  return render(React.createElement(Harness));
}

describe("useContextMenu", () => {
  it("starts closed with selectedIndex 0", () => {
    const { lastFrame } = makeHarness();
    expect(lastFrame()).toContain("closed:0");
  });

  it("open() sets isOpen to true and resets selectedIndex to 0", async () => {
    const { lastFrame, stdin } = makeHarness();
    stdin.write(DOWN);
    await new Promise(r => setTimeout(r, 20));
    stdin.write("o");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("open:0");
  });

  it("close() sets isOpen to false and resets selectedIndex", async () => {
    const { lastFrame, stdin } = makeHarness();
    stdin.write("o");
    await new Promise(r => setTimeout(r, 20));
    stdin.write(DOWN);
    await new Promise(r => setTimeout(r, 20));
    stdin.write("x");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("closed:0");
  });

  it("moveDown increments selectedIndex", async () => {
    const { lastFrame, stdin } = makeHarness();
    stdin.write(DOWN);
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain(":1");
  });

  it("moveDown clamps at count - 1 (3 for count=4)", async () => {
    const { lastFrame, stdin } = makeHarness();
    for (let i = 0; i < 10; i++) {
      stdin.write(DOWN);
      await new Promise(r => setTimeout(r, 10));
    }
    expect(lastFrame()).toContain(":3");
  });

  it("moveUp decrements selectedIndex", async () => {
    const { lastFrame, stdin } = makeHarness();
    stdin.write(DOWN);
    stdin.write(DOWN);
    await new Promise(r => setTimeout(r, 20));
    stdin.write(UP);
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain(":1");
  });

  it("moveUp clamps at 0", async () => {
    const { lastFrame, stdin } = makeHarness();
    stdin.write(UP);
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain(":0");
  });
});
