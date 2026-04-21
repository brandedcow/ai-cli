import { AnthropicProvider } from "./anthropic/index.js";
import { OllamaProvider } from "./ollama/index.js";
import type { Provider } from "./types.js";

export function getProvider(name: string): Provider {
  if (name === "anthropic") return new AnthropicProvider();
  return new OllamaProvider();
}

export type { Provider, StreamResult, ToolConfirmAction, ProviderMessage } from "./types.js";
