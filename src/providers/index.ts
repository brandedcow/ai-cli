import { AnthropicProvider } from "./anthropic.js";
import { OllamaProvider } from "./ollama.js";
import type { Provider } from "./types.js";

export function getProvider(name: string): Provider {
  if (name === "anthropic") return new AnthropicProvider();
  return new OllamaProvider();
}

export type { Provider, StreamResult, ToolConfirmAction, ProviderMessage } from "./types.js";
