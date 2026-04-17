const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "gemma4:26b";

type OllamaMessage = { role: string; content: string };

export async function streamOllama(
  messages: OllamaMessage[],
  model: string,
  system: string,
  onToken?: (token: string) => void
): Promise<string> {
  const allMessages: OllamaMessage[] = [
    { role: "system", content: system },
    ...messages,
  ];

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: allMessages, stream: true }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ollama error ${res.status}: ${text}`);
  }

  if (!res.body) throw new Error("No response body from Ollama");

  const decoder = new TextDecoder();
  let fullText = "";
  let buffer = "";

  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      const data = JSON.parse(line);
      const token: string = data.message?.content ?? "";
      if (onToken) {
        onToken(token);
      } else {
        process.stdout.write(token);
      }
      fullText += token;
    }
  }

  if (!onToken) process.stdout.write("\n");
  return fullText;
}
