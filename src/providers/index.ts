import { AnthropicProvider } from "./anthropic/index.js";
import { OllamaProvider } from "./ollama/index.js";
import type { Provider } from "./types.js";

const providers: Record<string, Provider> = {
  anthropic: new AnthropicProvider(),
  ollama: new OllamaProvider(),
};

export function registerProvider(name: string, provider: Provider): void {
  providers[name] = provider;
}

export function getProvider(name: string): Provider {
  const provider = providers[name];
  if (!provider) {
    throw new Error(`Unknown provider: ${name}. Available providers: ${Object.keys(providers).join(", ")}`);
  }
  return provider;
}

export type { Provider, StreamResult, ToolConfirmAction, ProviderMessage } from "./types.js";
