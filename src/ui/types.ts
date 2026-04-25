import type { Persona } from "../core/persona.js";
import type { ContextManager } from "../core/context.js";

export type AppMode = "normal" | "plan" | "auto";

export interface AppProps {
  model: string;
  provider: string;
  persona?: Persona;
  contextManager: ContextManager;
}
