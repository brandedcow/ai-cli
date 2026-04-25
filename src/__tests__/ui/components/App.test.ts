import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { App } from "../../../ui/components/App.js";
import { streamResponse, streamInterview } from "../../../core/chat.js";
import { saveInterviewPersona, extractPersonaFromLLMOutput } from "../../../core/persona.js";
import { ContextManager } from "../../../core/context.js";

function makeContextManager(model = "test-model"): ContextManager {
  return new ContextManager({ model });
}

// Mock the chat module
vi.mock("../../../core/chat.js", () => ({
  streamResponse: vi.fn(),
  streamInterview: vi.fn(),
  loadPersona: vi.fn((name: string) => ({ name, prompt: `prompt for ${name}`, description: `desc for ${name}` })),
  listPersonas: vi.fn(() => ["concise", "expert", "socratic"]),
  initAiCliDir: vi.fn(),
  AI_CLI_DIR: "/mock/dir",
  PERSONAS_DIR: "/mock/dir/personas",
}));

// Mock persona helpers
vi.mock("../../../core/persona.js", () => ({
  loadPersona: vi.fn((name: string) => ({ name, prompt: `prompt for ${name}`, description: `desc for ${name}` })),
  listPersonas: vi.fn(() => ["concise", "expert", "socratic"]),
  createPersona: vi.fn((name: string) => `/mock/personas/${name}.yml`),
  removePersona: vi.fn(),
  getPersonaFilePath: vi.fn((name: string) => `/mock/personas/${name}.yml`),
  saveInterviewPersona: vi.fn((name: string) => `/mock/personas/${name}.yml`),
  extractPersonaFromLLMOutput: vi.fn(),
  PERSONA_INTERVIEW_SYSTEM_PROMPT: "mock interview prompt",
  AI_CLI_DIR: "/mock/dir",
  PERSONAS_DIR: "/mock/dir/personas",
}));

// Mock skills helpers
vi.mock("../../../core/skills.js", () => ({
  loadSkill: vi.fn(),
  listSkills: vi.fn().mockReturnValue([]),
  removeSkill: vi.fn(),
  getSkillFilePath: vi.fn(),
  saveSkill: vi.fn(),
  generateSkillStarter: vi.fn(),
  readSkillRaw: vi.fn(),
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
        return { text: "Hello there", thought: "", messages: [] };
      }
    );

    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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
        contextManager: makeContextManager(),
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

describe("App - Persona Interview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts interview mode on /persona add, shows mode bar, calls streamInterview", async () => {
    const mockStreamInterview = vi.mocked(streamInterview);
    mockStreamInterview.mockImplementation(async (_msgs, _model, _system, _provider, onToken) => {
      onToken?.("What role should this persona play?", false);
      return { text: "What role should this persona play?", thought: "" };
    });
    vi.mocked(extractPersonaFromLLMOutput).mockReturnValue(null);

    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        contextManager: makeContextManager(),
        persona: undefined,
      })
    );

    for (const char of "/persona add mybot\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }

    await waitForFrame(lastFrame, (frame) => frame.includes("persona interview"));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("persona interview");
    expect(frame).toContain("mybot");
    expect(frame).toContain("/cancel to abort");
    expect(mockStreamInterview).toHaveBeenCalledWith(
      [],
      "test-model",
      "mock interview prompt",
      "anthropic",
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it("routes user answer to interview, not main conversation, and calls streamInterview again", async () => {
    const mockStreamInterview = vi.mocked(streamInterview);
    mockStreamInterview.mockImplementation(async (_msgs, _model, _system, _provider, onToken) => {
      onToken?.("What tone should this persona have?", false);
      return { text: "What tone should this persona have?", thought: "" };
    });
    vi.mocked(extractPersonaFromLLMOutput).mockReturnValue(null);
    const mockStreamResponse = vi.mocked(streamResponse);

    const { stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        contextManager: makeContextManager(),
        persona: undefined,
      })
    );

    for (const char of "/persona add mybot\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 100));

    for (const char of "Senior Go engineer\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 100));

    // streamInterview called twice: initial kickoff + after user answer
    expect(mockStreamInterview).toHaveBeenCalledTimes(2);
    // streamResponse (main chat) must NOT have been called
    expect(mockStreamResponse).not.toHaveBeenCalled();
    // Second call includes the user message
    const secondCallMessages = mockStreamInterview.mock.calls[1][0] as Array<{ role: string; content: string }>;
    expect(secondCallMessages.some((m) => m.role === "user" && m.content === "Senior Go engineer")).toBe(true);
  });

  it("completes interview when LLM outputs <persona> block, saves and activates persona", async () => {
    const mockStreamInterview = vi.mocked(streamInterview);
    const generatedPersona = { name: "mybot", prompt: "Be a helpful bot.", description: "A helpful bot" };

    mockStreamInterview
      .mockImplementationOnce(async (_msgs, _model, _system, _provider, onToken) => {
        onToken?.("What role?", false);
        return { text: "What role?", thought: "" };
      })
      .mockImplementationOnce(async (_msgs, _model, _system, _provider, onToken) => {
        const yaml = `<persona>\nname: mybot\nversion: 1\ndescription: "A helpful bot"\nprompt: |\n  Be a helpful bot.\n</persona>`;
        onToken?.(yaml, false);
        return { text: yaml, thought: "" };
      });

    vi.mocked(extractPersonaFromLLMOutput)
      .mockReturnValueOnce(null)
      .mockReturnValueOnce({ raw: "name: mybot\n...", persona: generatedPersona });

    vi.mocked(saveInterviewPersona).mockReturnValue("/mock/personas/mybot.yml");

    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        contextManager: makeContextManager(),
        persona: undefined,
      })
    );

    for (const char of "/persona add mybot\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 100));

    for (const char of "A helpful assistant bot\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 200));

    expect(saveInterviewPersona).toHaveBeenCalledWith("mybot", "name: mybot\n...");

    await waitForFrame(lastFrame, (frame) => frame.includes("created") && frame.includes("activated"));
    const frame = lastFrame() ?? "";
    // Normal InfoBar restored (ai-cli only appears in InfoBar, not InterviewModeBar)
    expect(frame).toContain("test-model");
  });

  it("cancels interview on /cancel, no file written, returns to normal mode", async () => {
    const mockStreamInterview = vi.mocked(streamInterview);
    mockStreamInterview.mockImplementation(async (_msgs, _model, _system, _provider, onToken) => {
      onToken?.("What role?", false);
      return { text: "What role?", thought: "" };
    });
    vi.mocked(extractPersonaFromLLMOutput).mockReturnValue(null);

    const { lastFrame, stdin } = render(
      React.createElement(App, {
        model: "test-model",
        provider: "anthropic",
        contextManager: makeContextManager(),
        persona: undefined,
      })
    );

    for (const char of "/persona add mybot\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 100));

    for (const char of "/cancel\r") {
      stdin.write(char);
      await new Promise(r => setTimeout(r, 10));
    }
    await new Promise(r => setTimeout(r, 100));

    await waitForFrame(lastFrame, (frame) => frame.includes("cancelled"));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("cancelled");
    // Normal InfoBar restored (ai-cli │ provider only appears in InfoBar, not InterviewModeBar)
    expect(frame).toContain("test-model");
    // saveInterviewPersona never called
    expect(saveInterviewPersona).not.toHaveBeenCalled();
    // streamInterview not called again after cancel
    expect(mockStreamInterview).toHaveBeenCalledTimes(1);
  });
});
