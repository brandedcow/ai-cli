import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { PersonaMenu } from "../../../ui/components/PersonaMenu.js";

const ITEMS = [
  { name: "concise", description: "Ultra-brief responses" },
  { name: "expert", description: "Senior engineer tone" },
  { name: "socratic" },
];

describe("PersonaMenu", () => {
  it("renders nothing when items is empty", () => {
    const { lastFrame } = render(
      React.createElement(PersonaMenu, { items: [], selectedIndex: 0 })
    );
    expect(lastFrame()).toBe("");
  });

  it("renders all item names", () => {
    const { lastFrame } = render(
      React.createElement(PersonaMenu, { items: ITEMS, selectedIndex: 0 })
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("concise");
    expect(frame).toContain("expert");
    expect(frame).toContain("socratic");
  });

  it("renders description when present", () => {
    const { lastFrame } = render(
      React.createElement(PersonaMenu, { items: ITEMS, selectedIndex: 0 })
    );
    expect(lastFrame()).toContain("Ultra-brief responses");
    expect(lastFrame()).toContain("Senior engineer tone");
  });

  it("highlights the selected item with › cursor", () => {
    const { lastFrame } = render(
      React.createElement(PersonaMenu, { items: ITEMS, selectedIndex: 1 })
    );
    const frame = lastFrame() ?? "";
    // Second item (expert) should have the cursor
    const lines = frame.split("\n");
    const expertLine = lines.find((l) => l.includes("expert"));
    expect(expertLine).toContain("›");
  });

  it("clamps selectedIndex beyond items length", () => {
    const { lastFrame } = render(
      React.createElement(PersonaMenu, { items: ITEMS, selectedIndex: 99 })
    );
    // Should not throw; last item gets selected
    const frame = lastFrame() ?? "";
    expect(frame).toContain("socratic");
  });
});
