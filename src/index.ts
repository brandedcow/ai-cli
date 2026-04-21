#!/usr/bin/env tsx
import "dotenv/config";
import { Command } from "commander";
import { runChat, runAsk } from "./core/chat.js";
import { initAiCliDir } from "./core/persona.js";
import { initSkillsDir } from "./core/skills.js";

try {
  initAiCliDir();
  initSkillsDir();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

const program = new Command();

program
  .name("ai")
  .description("AI assistant CLI powered by Claude")
  .version("1.0.0");

program
  .command("chat")
  .description("Start an interactive chat session")
  .option("-m, --model <model>", "Model to use")
  .option("-s, --system <prompt>", "System prompt")
  .option("-p, --provider <provider>", "Provider: anthropic (default) or ollama")
  .option("-P, --persona <name|path>", "Persona to use (built-in name or YAML file path)")
  .action(async (opts) => {
    await runChat(opts);
  });

program
  .command("ask <prompt>")
  .description("Ask a one-shot question and exit")
  .option("-m, --model <model>", "Model to use")
  .option("-s, --system <prompt>", "System prompt")
  .option("-p, --provider <provider>", "Provider: anthropic (default) or ollama")
  .option("-P, --persona <name|path>", "Persona to use (built-in name or YAML file path)")
  .action(async (prompt: string, opts) => {
    await runAsk(prompt, opts);
  });

// Default to chat if no command given
if (process.argv.length === 2) {
  process.argv.push("chat");
}

program.parse();
