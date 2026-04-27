export interface SlashCommand {
  name: string; // no leading slash
  description: string;
}

export const ALL_COMMANDS: SlashCommand[] = [
  { name: "help", description: "Show available commands" },
  { name: "clear", description: "Clear conversation history" },
  { name: "model", description: "Show current model and provider" },
  { name: "persona", description: "Manage personas: add | use | edit | remove" },
  { name: "skills", description: "List available skills" },
  { name: "plan", description: "Toggle plan mode (read-only tools, generates plan output)" },
  { name: "auto", description: "Toggle auto mode (auto-accepts safe tool calls)" },
  { name: "context", description: "View and manage context window usage" },
  { name: "tools", description: "List available tools and their descriptions" },
  { name: "exit", description: "Exit the application" },
];

export function filterCommands(query: string): SlashCommand[] {
  const q = query.toLowerCase();
  if (!q) return ALL_COMMANDS;
  return ALL_COMMANDS.filter((c) => c.name.startsWith(q));
}
