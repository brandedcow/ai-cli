import { loadSkill } from "../../core/skills.js";
import type { ContextManager } from "../../core/context.js";
import type { ChatManager } from "../hooks/useChatManager.js";
import type { SkillLifecycle } from "../hooks/useSkillLifecycle.js";
import type { ToolCoordinator } from "../hooks/useToolCoordinator.js";

export function skillFallbackCommand(
  name: string,
  args: string,
  chat: Pick<ChatManager, "pushEvent" | "startTurn">,
  skill: Pick<SkillLifecycle, "availableSkills">,
  onToolConfirm: ToolCoordinator["onToolConfirm"],
  model: string,
  provider: string,
  contextManager: ContextManager,
): void {
  const found = skill.availableSkills.find((s) => s.name === name);
  if (found) {
    try {
      const s = loadSkill(name);
      const effectiveContent = args ? `${s.prompt}\n\n${args}` : s.prompt;
      chat.pushEvent({ type: "user", text: `/${name}${args ? ` ${args}` : ""}` });
      void chat.startTurn(
        `/${name}${args ? ` ${args}` : ""}`,
        effectiveContent,
        model,
        provider,
        contextManager,
        onToolConfirm,
      );
    } catch (err) {
      chat.pushEvent({ type: "assistant", text: String(err instanceof Error ? err.message : err) });
    }
  } else {
    chat.pushEvent({ type: "assistant", text: `Unknown command: /${name}` });
  }
}
