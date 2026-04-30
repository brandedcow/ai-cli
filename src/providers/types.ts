import type { ToolStatus } from "../tools/index.js";

export type ToolConfirmAction =
  | { action: "approve" }
  | { action: "trust" }
  | { action: "decline" }
  | { action: "block"; message: string };

export interface StreamResult {
  text: string;
  thought: string;
  /** Full message history after the loop, in provider-native format. Use this as input for the next turn. */
  messages: ProviderMessage[];
}

export interface Provider {
  stream(
    messages: ProviderMessage[],
    model: string,
    system: string,
    onToken?: (token: string, isThinking: boolean) => void,
    onToolCall?: (
      name: string,
      input: Record<string, unknown>,
      result: string,
      status: ToolStatus,
    ) => void,
    onToolConfirm?: (
      name: string,
      input: Record<string, unknown>,
    ) => Promise<ToolConfirmAction>,
    /** Fired after each intermediate assistant turn (one that ends in tool_use), before tools execute. */
    onAssistantTurn?: (thought: string, text: string) => void,
    signal?: AbortSignal,
    cwd?: string,
    configDir?: string,
    tempDir?: string
  ): Promise<StreamResult>;
}

/** Normalized message type shared across providers */
export type ProviderMessage =
  | { role: "user" | "assistant"; content: string }
  | { role: "user" | "assistant"; content: unknown[] }
  | { role: "tool"; id: string; content: string; isError?: boolean };
