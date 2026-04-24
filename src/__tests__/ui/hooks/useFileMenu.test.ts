import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Text, useInput } from "ink";
import { useFileMenu } from "../../../ui/hooks/useFileMenu.js";

// Mock scanFiles so tests are deterministic
vi.mock("../../../utils/files.js", () => ({
  scanFiles: () => [
    { name: "App.tsx", relativePath: "src/ui/components/App.tsx" },
    { name: "chat.ts", relativePath: "src/core/chat.ts" },
    { name: "config.ts", relativePath: "src/core/config.ts" },
    { name: "README.md", relativePath: "README.md" },
  ],
  inferLanguage: (p: string) => p.endsWith(".ts") ? "ts" : "text",
}));

const DOWN = "\u001B[B";
const UP   = "\u001B[A";

function makeHarness(initial = "") {
  let externalSetRef: ((v: string) => void) | null = null;

  function Harness() {
    const [input, setInput] = React.useState(initial);
    const menu = useFileMenu(input);

    // expose a setter that goes through handleInputChange so _isOpen is updated
    externalSetRef = (v: string) => menu.handleInputChange(v, setInput);

    useInput((char, key) => {
      if (key.upArrow)   menu.moveUp();
      if (key.downArrow) menu.moveDown(menu.filteredFiles.length);
      if (char === "x")  menu.close();
    });

    return React.createElement(
      Text,
      null,
      `${menu.isOpen ? "open" : "closed"}:${menu.selectedIndex}:${menu.filteredFiles.length}:${menu.getSelectedFile()?.name ?? "none"}`
    );
  }

  const result = render(React.createElement(Harness));
  return { ...result, setInput: (v: string) => externalSetRef?.(v) };
}

describe("useFileMenu", () => {
  it("starts closed", () => {
    const { lastFrame } = makeHarness("");
    expect(lastFrame()).toContain("closed:0");
  });

  it("opens when input contains @", async () => {
    const { lastFrame, setInput } = makeHarness("");
    setInput("@");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("open:");
  });

  it("stays closed when no @ in input", () => {
    const { lastFrame } = makeHarness("hello world");
    expect(lastFrame()).toContain("closed:");
  });

  it("filters files by query after @", async () => {
    const { lastFrame, setInput } = makeHarness("");
    setInput("@chat");
    await new Promise(r => setTimeout(r, 20));
    // Only chat.ts matches "chat"
    expect(lastFrame()).toContain(":1:");
  });

  it("shows all files with empty query", async () => {
    const { lastFrame, setInput } = makeHarness("");
    setInput("@");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain(":4:");
  });

  it("moveDown increments selectedIndex", async () => {
    const { lastFrame, stdin, setInput } = makeHarness("");
    setInput("@");
    await new Promise(r => setTimeout(r, 20));
    stdin.write(DOWN);
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("open:1:");
  });

  it("moveUp clamps at 0", async () => {
    const { lastFrame, stdin, setInput } = makeHarness("");
    setInput("@");
    await new Promise(r => setTimeout(r, 20));
    stdin.write(UP);
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("open:0:");
  });

  it("getSelectedFile returns correct file", async () => {
    const { lastFrame, setInput } = makeHarness("");
    setInput("@App");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("App.tsx");
  });

  it("close() closes the menu", async () => {
    const { lastFrame, stdin, setInput } = makeHarness("");
    setInput("@");
    await new Promise(r => setTimeout(r, 20));
    stdin.write("x");
    await new Promise(r => setTimeout(r, 20));
    expect(lastFrame()).toContain("closed:");
  });
});

describe("useFileMenu.replaceAtQuery", () => {
  it("replaces trailing @query with full path", () => {
    // @query must be at end of string (user is still typing)
    const input = "explain @App";
    function Harness() {
      const menu = useFileMenu(input);
      const replaced = menu.replaceAtQuery(input, { name: "App.tsx", relativePath: "src/ui/components/App.tsx" });
      return React.createElement(Text, null, replaced);
    }
    const { lastFrame } = render(React.createElement(Harness));
    expect(lastFrame()).toContain("explain @src/ui/components/App.tsx");
  });

  it("preserves text before the @query", () => {
    const input = "before @chat";
    function Harness() {
      const menu = useFileMenu(input);
      const replaced = menu.replaceAtQuery(input, { name: "chat.ts", relativePath: "src/core/chat.ts" });
      return React.createElement(Text, null, replaced);
    }
    const { lastFrame } = render(React.createElement(Harness));
    expect(lastFrame()).toContain("before @src/core/chat.ts");
  });

  it("returns input unchanged when no @ present", () => {
    const input = "no at sign here";
    function Harness() {
      const menu = useFileMenu(input);
      const replaced = menu.replaceAtQuery(input, { name: "chat.ts", relativePath: "src/core/chat.ts" });
      return React.createElement(Text, null, replaced);
    }
    const { lastFrame } = render(React.createElement(Harness));
    expect(lastFrame()).toContain("no at sign here");
  });
});

describe("useFileMenu.cancelAtQuery", () => {
  it("removes the trailing @query token from input", () => {
    const input = "hello @App";
    function Harness() {
      const menu = useFileMenu(input);
      const cancelled = menu.cancelAtQuery(input);
      return React.createElement(Text, null, JSON.stringify(cancelled));
    }
    const { lastFrame } = render(React.createElement(Harness));
    // JSON.stringify preserves trailing space
    expect(lastFrame()).toContain('"hello "');
  });

  it("removes bare @ with no query", () => {
    const input = "message @";
    function Harness() {
      const menu = useFileMenu(input);
      const cancelled = menu.cancelAtQuery(input);
      return React.createElement(Text, null, JSON.stringify(cancelled));
    }
    const { lastFrame } = render(React.createElement(Harness));
    expect(lastFrame()).toContain('"message "');
  });
});
