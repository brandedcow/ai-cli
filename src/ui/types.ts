import type { Persona } from "../core/persona.js";
import type { ContextManager } from "../core/context.js";

export interface AppProps {
  model: string;
  provider: string;
  persona?: Persona;
  contextManager: ContextManager;
}
