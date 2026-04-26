import type { Tool } from "../../tools/index.js";

const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "gemma4:26b";

export interface OllamaTool {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

export function toOllamaTools(tools: Tool[]): OllamaTool[] {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description ?? "",
      parameters: t.input_schema,
    },
  }));
}

export type OllamaMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
  tool_call_id?: string;
};

export type OllamaToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: Record<string, unknown> };
};

export async function streamOllama(
  messages: OllamaMessage[],
  model: string,
  system: string,
  tools?: OllamaTool[],
  onToken?: (token: string, isThinking: boolean) => void,
  signal?: AbortSignal
): Promise<{ text: string; thinking: string; toolCalls: OllamaToolCall[] }> {
  const allMessages: OllamaMessage[] = [
    { role: "system", content: system },
    ...messages,
  ];

  const body: Record<string, unknown> = { model, messages: allMessages, stream: true };
  if (tools && tools.length > 0) body.tools = tools;

  const decoder = new TextDecoder();
  let fullText = "";
  let fullThinking = "";
  let buffer = "";
  let toolCalls: OllamaToolCall[] = [];

  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ollama error ${res.status}: ${text}`);
    }

    if (!res.body) throw new Error("No response body from Ollama");

    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const data = JSON.parse(line);

        const content: string = data.message?.content ?? "";
        const thinking: string = data.message?.thinking ?? "";

        if (content) {
          if (onToken) onToken(content, false);
          else process.stdout.write(content);
          fullText += content;
        }
        if (thinking) {
          if (onToken) onToken(thinking, true);
          else process.stdout.write(thinking);
          fullThinking += thinking;
        }

        if (data.message?.tool_calls) {
          toolCalls.push(...(data.message.tool_calls as OllamaToolCall[]));
        }
      }
    }
  } catch (err) {
    if ((err as Error)?.name !== "AbortError") throw err;
  }

  if (!onToken && toolCalls.length === 0) process.stdout.write("\n");
  return { text: fullText, thinking: fullThinking, toolCalls };
}
