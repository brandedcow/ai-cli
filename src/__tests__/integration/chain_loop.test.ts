import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { streamResponse } from "../../core/chat.js";
import { registerProvider } from "../../providers/index.js";
import { SimulatorProvider } from "../helpers/SimulatorProvider.js";

describe("Integration Suite", () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "ai-cli-integration-"));
    await writeFile(join(tmpDir, "secret.txt"), "The magic word is: integration");
  });

  afterAll(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe("Tool Chaining (ls -> read_file)", () => {
    it("should successfully read a file discovered via ls", async () => {
      const events: string[] = [];
      
      const simulator = new SimulatorProvider([
        () => ({
          thought: "I need to see what is in the directory.",
          text: "Listing files...",
          toolCalls: [{ id: "t1", name: "shell_exec", input: { command: "ls" } }]
        }),
        (msgs) => {
          const lastMsg = msgs.find(m => m.role === "tool" && m.id === "t1");
          if (lastMsg && lastMsg.content.includes("secret.txt")) {
            return {
              thought: "I found secret.txt. Reading it now.",
              text: "Reading secret.txt...",
              toolCalls: [{ id: "t2", name: "file_manager", input: { operation: "read", path: "secret.txt" } }]
            };
          }
          return { thought: "Error", text: "I couldn't find secret.txt", toolCalls: [] };
        },
        (msgs) => {
          const lastMsg = msgs.find(m => m.role === "tool" && m.id === "t2");
          if (lastMsg && lastMsg.content.includes("magic word")) {
            return {
              thought: "I have the info.",
              text: `The secret is: ${lastMsg.content}`,
              toolCalls: []
            };
          }
          return { thought: "Error", text: "Failed to read content", toolCalls: [] };
        }
      ]);

      registerProvider("simulator", simulator);

      const onToolCall = (name: string, _input: any, _result: string, status: string) => {
        events.push(`tool:${name}:${status}`);
      };

      const result = await streamResponse(
        [{ role: "user", content: "What is the secret in this folder?" }],
        "sim-model",
        "SYSTEM",
        "simulator",
        undefined,
        onToolCall,
        undefined,
        undefined,
        undefined,
        tmpDir
      );

      expect(events).toEqual([
        "tool:shell_exec:success",
        "tool:file_manager:success"
      ]);
      expect(result.text).toContain("The magic word is: integration");
      expect(result.messages).toHaveLength(6);
    });

    it("should handle tool errors and allow AI to recover", async () => {
      const events: string[] = [];
      
      const simulator = new SimulatorProvider([
        () => ({
          thought: "Trying bad command",
          text: "Running...",
          toolCalls: [{ id: "t1", name: "shell_exec", input: { command: "non_existent_command" } }]
        }),
        (msgs) => {
          const toolMsg = msgs.find(m => m.role === "tool" && m.id === "t1");
          if (toolMsg && (toolMsg as any).isError) {
            return {
              thought: "The command failed. I will list files instead.",
              text: "Command failed, listing files...",
              toolCalls: [{ id: "t2", name: "file_manager", input: { operation: "list", path: "." } }]
            };
          }
          return { thought: "Error", text: "Didn't see tool error", toolCalls: [] };
        },
        () => ({
          thought: "Done",
          text: "I recovered from the error.",
          toolCalls: []
        })
      ]);

      registerProvider("simulator-error", simulator);

      const onToolCall = (name: string, _input: any, _result: string, status: string) => {
        events.push(`tool:${name}:${status}`);
      };

      const result = await streamResponse(
        [{ role: "user", content: "Do something" }],
        "sim-model",
        "SYSTEM",
        "simulator-error",
        undefined,
        onToolCall,
        undefined,
        undefined,
        undefined,
        tmpDir
      );

      expect(events).toEqual([
        "tool:shell_exec:error",
        "tool:file_manager:success"
      ]);
      expect(result.text).toBe("I recovered from the error.");
    });
  });

  describe("Environment Isolation", () => {
    it("should use the provided configDir and allow access to it", async () => {
      const customConfigDir = join(tmpDir, "custom-config");
      await mkdir(customConfigDir);
      await writeFile(join(customConfigDir, "config.json"), '{"test": true}');

      const simulator = new SimulatorProvider([
        () => ({
          thought: "Reading from custom config",
          text: "Reading config...",
          toolCalls: [{ id: "t1", name: "file_manager", input: { operation: "read", path: join(customConfigDir, "config.json") } }]
        }),
        () => ({
          thought: "Done",
          text: "Success",
          toolCalls: []
        })
      ]);

      registerProvider("simulator-config", simulator);

      const result = await streamResponse(
        [{ role: "user", content: "Read config" }],
        "sim-model",
        "SYSTEM",
        "simulator-config",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        tmpDir,
        customConfigDir
      );

      const lastToolMsg = result.messages.find(m => m.role === "tool");
      expect(lastToolMsg).toBeDefined();
      expect((lastToolMsg as any).content).toContain('"test": true');
      expect((lastToolMsg as any).isError).toBeFalsy();
    });
  });
});
