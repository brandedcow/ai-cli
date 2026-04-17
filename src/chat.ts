import React from "react";
import Anthropic from "@anthropic-ai/sdk";
import { render } from "ink";
import { getClient } from "./client.js";
import { DEFAULT_MODEL, DEFAULT_SYSTEM, MAX_TOKENS } from "./config.js";
import { streamOllama, DEFAULT_OLLAMA_MODEL } from "./ollama.js";
import { App } from "./ui/App.js";

type Message = Anthropic.MessageParam;

export async function streamResponse(
  messages: Message[],
  model: string,
  system: string,
  provider: string = "anthropic",
  onToken?: (token: string) => void
): Promise<string> {
  if (provider === "ollama") {
    return streamOllama(
      messages as { role: string; content: string }[],
      model,
      system,
      onToken
    );
  }

  const client = getClient();
  let fullText = "";

  const stream = await client.messages.stream({
    model,
    max_tokens: MAX_TOKENS,
    system: [
      {
        type: "text",
        text: system,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages,
  });

  for await (const event of stream) {
    if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      const token = event.delta.text;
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

export async function runChat(opts: {
  model?: string;
  system?: string;
  provider?: string;
}): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const system = opts.system ?? DEFAULT_SYSTEM;

  const { waitUntilExit } = render(
    React.createElement(App, { model, provider, system })
  );
  await waitUntilExit();
}

export async function runAsk(
  prompt: string,
  opts: { model?: string; system?: string; provider?: string }
): Promise<void> {
  const provider = opts.provider ?? "ollama";
  const model =
    opts.model ?? (provider === "ollama" ? DEFAULT_OLLAMA_MODEL : DEFAULT_MODEL);
  const system = opts.system ?? DEFAULT_SYSTEM;

  process.stdout.write("AI: ");
  await streamResponse(
    [{ role: "user", content: prompt }],
    model,
    system,
    provider
  );
}
