import type { Provider, ProviderMessage, StreamResult, ToolConfirmAction } from "../../providers/types.js";
import { runAgentLoop } from "../../core/runner.js";
import type { PendingToolCall } from "../../tools/runner.js";

export type SimulatorResponse = {
  text: string;
  thought: string;
  toolCalls: PendingToolCall[];
};

export type SimulatorLogic = (messages: ProviderMessage[]) => SimulatorResponse;

/**
 * A stateful provider for integration testing.
 * Instead of a static list, it takes a logic function or a script of turns.
 */
export class SimulatorProvider implements Provider {
  private turnIdx = 0;

  constructor(private script: Array<SimulatorResponse | SimulatorLogic>) {}

  async stream(
    messages: ProviderMessage[],
    _model: string,
    _system: string,
    onToken?: (token: string, isThinking: boolean) => void,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mirrors Provider interface ToolStatus
    onToolCall?: (name: string, input: Record<string, unknown>, result: string, status: any) => void,
    onToolConfirm?: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>,
    onAssistantTurn?: (thought: string, text: string) => void,
    signal?: AbortSignal,
    cwd?: string,
    configDir?: string,
    tempDir?: string
  ): Promise<StreamResult> {
    this.turnIdx = 0;

    return runAgentLoop<ProviderMessage>(
      messages,
      async (currentMsgs) => {
        const step = this.script[this.turnIdx++];
        if (!step) {
          return { text: "No more responses in simulator script", thought: "", toolCalls: [] };
        }

        const res = typeof step === "function" ? step(currentMsgs) : step;
        
        if (onToken) {
          if (res.thought) onToken(res.thought, true);
          if (res.text) onToken(res.text, false);
        }
        
        return { ...res, state: undefined };
      },
      (msgs, text, thought, toolCalls) => {
        return [...msgs, { role: "assistant", content: text, thought, tool_calls: toolCalls }]; 
      },
      (msgs, results) => {
        return [...msgs, ...results.map(r => ({ role: "tool" as const, id: r.id, content: r.content, isError: r.isError }))];
      },
      { onToken, onToolCall, onToolConfirm, onAssistantTurn, signal, cwd, configDir, tempDir }
    ) as Promise<StreamResult>;
  }
}
