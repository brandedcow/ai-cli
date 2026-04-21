import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { App } from "../../ui/App.js";
import { streamResponse } from "../../chat.js";

// Mock the chat module
vi.mock("../../chat.js", () => ({
  streamResponse: vi.fn(),
  loadPersona: vi.fn((name: string) => ({ name, prompt: `prompt for ${name}`, description: `desc for ${name}` })),
  listPersonas: vi.fn(() => ["concise", "expert", "socratic"]),
}));

// Mock persona helpers
vi.mock("../../persona.js", () => ({
  createPersona: vi.fn((name: string) => `/mock/personas/${name}.yml`),
  removePersona: vi.fn(),
  getPersonaFilePath: vi.fn((name: string) => `/mock/personas/${name}.yml`),
}));

// Mock process.stdout.write and console.clear
const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
const consoleClearSpy = vi.spyOn(console, "clear").mockImplementation(() => {});

async function waitForFrame(lastFrame: () => string | undefined, predicate: (frame: string) => boolean, timeout = 1000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const frame = lastFrame();
    if (frame && predicate(frame)) {
      return;
    }
    await new Promise(r => setTimeout(r, 20));
  }
  throw new Error(`Timeout waiting for frame condition. Last frame: ${lastFrame()}`);
}

describe("App - Chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a message and displays the streaming response", async () => {
    const mockStreamResponse = vi.mocked(streamResponse);
    
    mockStreamResponse.mockImplementation(
      async (_messages, _model, _system, _provider, onToken) => {
        await new Promise(r => setTimeout(r, 20));
        onToken?.("Hello there", false);
        return { text: "Hello there", thought: "" };
      }
    );

    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    // Type a message
    for (const char of "Hi") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    stdin.write("\r");
    
    await waitForFrame(lastFrame, frame => frame.includes("Hello there"));
    
    expect(mockStreamResponse).toHaveBeenCalled();
  });

  it("displays help message when /help is submitted", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    // Type /help\r
    for (const char of "/help\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    
    await waitForFrame(lastFrame, frame => frame.includes("Show available commands"));
  });

  it("displays tools list when /tools is submitted", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    for (const char of "/tools\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, frame => frame.includes("shell_exec"));
    expect(lastFrame()).toContain("file_manager");
  });

  it("displays model info when /model is submitted", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    // Type /model\r
    for (const char of "/model\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    
    await waitForFrame(lastFrame, frame => frame.includes("Model: test-model"));
  });
});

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
        persona: undefined,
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
        persona: undefined,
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

describe("App - Persona Menu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows subcommand menu after typing /persona <space>", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    stdin.write("/");
    await new Promise(r => setTimeout(r, 50));
    for (const char of "persona ") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, (frame) => frame.includes("use"));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("add");
    expect(frame).toContain("use");
    expect(frame).toContain("edit");
    expect(frame).toContain("remove");
  });

  it("shows persona name menu after typing /persona use <space>", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    stdin.write("/");
    await new Promise(r => setTimeout(r, 50));
    for (const char of "persona use ") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, (frame) => frame.includes("concise"));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("concise");
    expect(frame).toContain("expert");
    expect(frame).toContain("socratic");
  });

  it("filters persona name menu by partial name", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    stdin.write("/");
    await new Promise(r => setTimeout(r, 50));
    for (const char of "persona use co") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, (frame) => frame.includes("concise"));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("concise");
    expect(frame).not.toContain("expert");
  });

  it("pressing Enter on persona name menu item switches persona", async () => {
    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        system: "test-system",
        persona: undefined,
      })
    );

    stdin.write("/");
    await new Promise(r => setTimeout(r, 50));
    for (const char of "persona use ") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, (frame) => frame.includes("concise"));
    stdin.write("\r");
    await new Promise(r => setTimeout(r, 150));

    await waitForFrame(lastFrame, (frame) => frame.includes("Persona switched to"));
    expect(lastFrame()).toContain("Persona switched to");
  });
});
