import { describe, it, expect } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Box, Text } from "ink";
import { MenuPicker } from "../../../ui/components/MenuPicker.js";

describe("MenuPicker", () => {
  const ITEMS = [
    { name: "item1", desc: "description 1" },
    { name: "item2", desc: "description 2" },
    { name: "item3", desc: "description 3" },
    { name: "item4", desc: "description 4" },
    { name: "item5", desc: "description 5" },
  ];

  const renderItem = (item: { name: string; desc: string }, isSelected: boolean) => (
    <Box>
      <Text color={isSelected ? "cyan" : "white"}>{item.name}</Text>
    </Box>
  );

  it("renders visible items", () => {
    const { lastFrame } = render(
      React.createElement(MenuPicker, {
        items: ITEMS,
        selectedIndex: 0,
        renderItem,
        maxVisible: 3,
      })
    );
    const frame = lastFrame() ?? "";
    expect(frame).toContain("item1");
    expect(frame).toContain("item2");
    expect(frame).toContain("item3");
    expect(frame).not.toContain("item4");
    expect(frame).toContain("2 more...");
  });

  it("scrolls window as selectedIndex moves", () => {
    const { lastFrame } = render(
      React.createElement(MenuPicker, {
        items: ITEMS,
        selectedIndex: 3, // item4
        renderItem,
        maxVisible: 3,
      })
    );
    const frame = lastFrame() ?? "";
    // Window should be item2, item3, item4 or item3, item4, item5?
    // Math: windowStart = Math.max(0, Math.min(3 - 3 + 1, 5 - 3)) = Math.max(0, Math.min(1, 2)) = 1
    // windowStart = 1 -> items[1], items[2], items[3] -> item2, item3, item4
    expect(frame).not.toContain("item1");
    expect(frame).toContain("item2");
    expect(frame).toContain("item3");
    expect(frame).toContain("item4");
    expect(frame).not.toContain("item5");
    expect(frame).toContain("1 more...");
  });

  it("renders nothing if items list is empty", () => {
    const { lastFrame } = render(
      React.createElement(MenuPicker, {
        items: [],
        selectedIndex: 0,
        renderItem,
      })
    );
    expect(lastFrame()).toBe("");
  });
});
