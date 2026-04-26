import { loadPersona, listPersonas, getPersonaFilePath } from "../../core/persona.js";
import type { ContextManager, ContextUsage } from "../../core/context.js";
import type { ChatManager } from "../hooks/useChatManager.js";
import type { PersonaLifecycle } from "../hooks/usePersonaLifecycle.js";

export function personaCommand(
  args: string,
  persona: Pick<PersonaLifecycle, "switchPersona" | "startInterview" | "runInterviewTurn" | "removePersona" | "persona">,
  chat: Pick<ChatManager, "pushEvent" | "llmMessages">,
  contextManager: ContextManager,
  setContextUsage: (u: ContextUsage) => void,
  model: string,
  provider: string,
): void {
  const pushMsg = (text: string) => chat.pushEvent({ type: "assistant", text });
  const parts = args.trim().split(/\s+/);
  const sub = parts[0]?.toLowerCase();
  const name = parts.slice(1).join(" ").trim();

  if (sub === "use") {
    if (!name) { pushMsg("Usage: /persona use <name>"); return; }
    try {
      const msg = persona.switchPersona(name, contextManager);
      setContextUsage(contextManager.getUsage(chat.llmMessages));
      pushMsg(msg);
    } catch (err) {
      pushMsg(String(err instanceof Error ? err.message : err));
    }
  } else if (sub === "add") {
    if (!name) { pushMsg("Usage: /persona add <name>"); return; }
    pushMsg(`Starting persona interview for "${name}". Type /cancel to abort.`);
    persona.startInterview(name);
    void persona.runInterviewTurn("", model, provider, chat.pushEvent);
  } else if (sub === "edit") {
    if (!name) { pushMsg("Usage: /persona edit <name>"); return; }
    try {
      const p = loadPersona(name);
      const filepath = getPersonaFilePath(name);
      const content = `# Persona: ${p.name}\n# File: ${filepath}\n\nname: ${p.name}\n${p.description !== undefined ? `description: "${p.description}"\n` : ""}prompt: |\n  ${p.prompt.replace(/\n/g, "\n  ")}`;
      pushMsg(`Persona file for "${name}":\n\n${content}\n\nAsk me to make changes and I'll show you the updated YAML to save.`);
    } catch (err) {
      pushMsg(String(err instanceof Error ? err.message : err));
    }
  } else if (sub === "remove") {
    if (!name) { pushMsg("Usage: /persona remove <name>"); return; }
    try {
      const msg = persona.removePersona(name, contextManager);
      setContextUsage(contextManager.getUsage(chat.llmMessages));
      pushMsg(msg);
    } catch (err) {
      pushMsg(String(err instanceof Error ? err.message : err));
    }
  } else {
    const names = listPersonas();
    if (names.length === 0) {
      pushMsg(`No personas found in ~/.ai-cli/personas/\n\nCreate one with: /persona add <name>`);
    } else {
      const lines = names.map((n) => {
        const star = persona.persona?.name === n ? "* " : "  ";
        try {
          const p = loadPersona(n);
          const desc = p.description ?? (p.prompt ? p.prompt.split(".")[0] : "");
          return `${star}${n}${desc ? ` — ${desc}` : ""}`;
        } catch {
          return `${star}${n}`;
        }
      });
      pushMsg(`Available personas:\n${lines.join("\n")}\n\nCommands: /persona use <name> | /persona add <name> | /persona edit <name> | /persona remove <name>`);
    }
  }
}
