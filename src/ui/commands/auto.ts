import { CommandHandler } from "./registry.js";

export const autoCommand: CommandHandler = (ctx) => {
  ctx.setMode((prev) => (prev === "auto" ? "normal" : "auto"));
};
