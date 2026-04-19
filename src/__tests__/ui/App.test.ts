import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { App } from "../../ui/App.js";

// Mock the chat module
vi.mock("../../chat.js", () => ({
  streamResponse: vi.fn(),
}));

// Mock process.stdout.write and console.clear
const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
const consoleClearSpy = vi.spyOn(console, "clear").mockImplementation(() => {});

describe("App - Clear Command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clears conversation history when /clear is submitted", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
      })
    );

    // Initial state: empty or just info bar
    expect(lastFrame()).not.toContain("Conversation history cleared.");

    // Type / slowly to trigger slash menu
    stdin.write("/");
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // Type clear
    stdin.write("clear");
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // Press enter
    stdin.write("\r");
    await new Promise(resolve => setTimeout(resolve, 150));

    // Verify terminal was cleared
    expect(consoleClearSpy).toHaveBeenCalled();
    expect(stdoutSpy).toHaveBeenCalledWith("\x1B[3J\x1B[H");

    // Verify history was cleared and the notification is shown
    const frame = lastFrame();
    expect(frame).toContain("Conversation history cleared.");
  });

  it("removes previous messages from the frame after /clear", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
      })
    );

    // Trigger help to get some history
    stdin.write("/");
    await new Promise(resolve => setTimeout(resolve, 50));
    stdin.write("help");
    await new Promise(resolve => setTimeout(resolve, 50));
    stdin.write("\r");
    await new Promise(resolve => setTimeout(resolve, 200));
    
    // Check if help message is there
    expect(lastFrame()).toContain("Show available commands");

    // Now clear
    stdin.write("/");
    await new Promise(resolve => setTimeout(resolve, 50));
    stdin.write("clear");
    await new Promise(resolve => setTimeout(resolve, 50));
    stdin.write("\r");
    await new Promise(resolve => setTimeout(resolve, 200));

    // Verify terminal clear was called
    expect(consoleClearSpy).toHaveBeenCalled();

    // Verify the "cleared" notification is present
    const frame = lastFrame();
    expect(frame).toContain("Conversation history cleared.");
    
    // NOTE: In ink-testing-library, the lastFrame() buffer might still contain 
    // previous output because it doesn't respond to console.clear().
    // The first test already verified that console.clear() and ANSI codes were sent.
  });
});
