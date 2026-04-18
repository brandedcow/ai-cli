export interface SlashCommand {
  name: string; // no leading slash
  description: string;
}

export const ALL_COMMANDS: SlashCommand[] = [
  { name: "help", description: "Show available commands" },
  { name: "clear", description: "Clear conversation history" },
  { name: "model", description: "Show current model and provider" },
  { name: "exit", description: "Exit the application" },
];

export function filterCommands(query: string): SlashCommand[] {
  const q = query.toLowerCase();
  if (!q) return ALL_COMMANDS;
  return ALL_COMMANDS.filter((c) => c.name.startsWith(q));
}
