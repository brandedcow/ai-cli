import type { Dispatch, SetStateAction } from "react";
import type { ContextManager, ContextUsage } from "../../core/context.js";
import type { ChatManager } from "../hooks/useChatManager.js";
import type { PersonaLifecycle } from "../hooks/usePersonaLifecycle.js";
import type { SkillLifecycle } from "../hooks/useSkillLifecycle.js";
import type { ToolCoordinator } from "../hooks/useToolCoordinator.js";
import type { SkillsPanelState } from "../hooks/useSkillsPanel.js";
import type { AppMode } from "../types.js";

export interface CommandContext {
  exit: () => void;
  model: string;
  provider: string;
  contextManager: ContextManager;
  setContextUsage: (u: ContextUsage) => void;
  setClearCount: Dispatch<SetStateAction<number>>;
  setMode: Dispatch<SetStateAction<AppMode>>;
  chat: Pick<ChatManager, "pushEvent" | "clearHistory" | "startTurn" | "isLoading" | "llmMessages">;
  persona: Pick<PersonaLifecycle, "switchPersona" | "startInterview" | "runInterviewTurn" | "removePersona" | "persona">;
  skill: Pick<SkillLifecycle, "refreshSkills" | "availableSkills">;
  tools: Pick<ToolCoordinator, "onToolConfirm">;
  contextMenu: { open: () => void };
  skillsPanel: Pick<SkillsPanelState, "open">;
}

export type CommandHandler = (ctx: CommandContext, args: string) => void;

const handlers = new Map<string, CommandHandler>();
let fallbackHandler: CommandHandler | null = null;

export function register(name: string, handler: CommandHandler): void {
  handlers.set(name, handler);
}

export function setFallback(handler: CommandHandler): void {
  fallbackHandler = handler;
}

export function execute(name: string, ctx: CommandContext, args: string): void {
  const handler = handlers.get(name);
  if (handler) {
    handler(ctx, args);
    return;
  }
  if (fallbackHandler) {
    fallbackHandler(ctx, `${name} ${args}`.trim());
    return;
  }
  ctx.chat.pushEvent({ type: "assistant", text: `Unknown command: /${name}` });
}

// Register built-in commands
import { clearCommand } from "./clear.js";
import { helpCommand } from "./help.js";
import { modelCommand } from "./model.js";
import { toolsCommand } from "./tools.js";
import { contextCommand } from "./context.js";
import { skillsCommand } from "./skills.js";
import { personaCommand } from "./persona.js";
import { planCommand } from "./plan.js";
import { autoCommand } from "./auto.js";
import { skillFallbackCommand } from "./skill_fallback.js";

register("exit", (ctx) => ctx.exit());
register("clear", (ctx) => clearCommand(ctx.chat, ctx.contextManager, ctx.setContextUsage, ctx.setClearCount));
register("help", (ctx) => helpCommand(ctx.chat.pushEvent));
register("model", (ctx) => modelCommand(ctx.chat.pushEvent, ctx.model, ctx.provider));
register("tools", (ctx) => toolsCommand(ctx.chat.pushEvent));
register("context", (ctx) => contextCommand(ctx.chat.isLoading, ctx.contextMenu.open));
register("skills", (ctx) => skillsCommand(ctx.skill, ctx.skillsPanel));
register("plan", (ctx) => planCommand(ctx, ""));
register("auto", (ctx) => autoCommand(ctx, ""));
register("persona", (ctx, args) => personaCommand(
  args,
  ctx.persona,
  ctx.chat,
  ctx.contextManager,
  ctx.setContextUsage,
  ctx.model,
  ctx.provider,
));
setFallback((ctx, nameAndArgs) => {
  const spaceIdx = nameAndArgs.indexOf(" ");
  const name = spaceIdx === -1 ? nameAndArgs : nameAndArgs.slice(0, spaceIdx);
  const args = spaceIdx === -1 ? "" : nameAndArgs.slice(spaceIdx + 1);
  skillFallbackCommand(name, args, ctx.chat, ctx.skill, ctx.tools.onToolConfirm, ctx.model, ctx.provider, ctx.contextManager);
});
