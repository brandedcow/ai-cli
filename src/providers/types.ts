import type { ToolStatus } from "../tools/index.js";

export type ToolConfirmAction =
  | { action: "allow"; text?: string }
  | { action: "discuss" };

export interface StreamResult {
  text: string;
  thought: string;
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
      status: ToolStatus
    ) => void,
    onToolConfirm?: (
      name: string,
      input: Record<string, unknown>
    ) => Promise<ToolConfirmAction>
  ): Promise<StreamResult>;
}

/** Normalized message type shared across providers */
export type ProviderMessage =
  | { role: "user" | "assistant"; content: string }
  | { role: "user" | "assistant"; content: unknown[] };
