import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { InputBar } from "../../../ui/components/InputBar.js";

describe("InputBar", () => {
  it("renders prompt symbol ›", () => {
    const { lastFrame } = render(
      React.createElement(InputBar, {
        value: "",
        onChange: vi.fn(),
        onSubmit: vi.fn(),
        isLoading: false,
      })
    );
    expect(lastFrame()).toContain("›");
  });

  it("shows 'waiting...' when loading", () => {
    const { lastFrame } = render(
      React.createElement(InputBar, {
        value: "",
        onChange: vi.fn(),
        onSubmit: vi.fn(),
        isLoading: true,
      })
    );
    expect(lastFrame()).toContain("waiting...");
  });

  it("does not show 'waiting...' when not loading", () => {
    const { lastFrame } = render(
      React.createElement(InputBar, {
        value: "",
        onChange: vi.fn(),
        onSubmit: vi.fn(),
        isLoading: false,
      })
    );
    expect(lastFrame()).not.toContain("waiting...");
  });

  it("shows current value", () => {
    const { lastFrame } = render(
      React.createElement(InputBar, {
        value: "hello world",
        onChange: vi.fn(),
        onSubmit: vi.fn(),
        isLoading: false,
      })
    );
    expect(lastFrame()).toContain("hello world");
  });

  it("calls onSubmit when Enter is pressed", async () => {
    const onSubmit = vi.fn();
    const { stdin } = render(
      React.createElement(InputBar, {
        value: "test",
        onChange: vi.fn(),
        onSubmit,
        isLoading: false,
      })
    );
    stdin.write("\r");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onSubmit).toHaveBeenCalledWith("test");
  });
});
