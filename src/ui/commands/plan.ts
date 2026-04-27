import { CommandHandler } from "./registry.js";

export const planCommand: CommandHandler = (ctx) => {
  ctx.setMode((prev) => (prev === "plan" ? "normal" : "plan"));
};
