import React, { useState, useCallback, useRef, useMemo } from "react";
import { Box, Static, useApp, useInput, useStdout } from "ink";
import { InfoBar, InterviewModeBar } from "./InfoBar.js";
import { Message, StreamingMessage, type ChatMessage } from "./Message.js";
import { ToolCall, type ToolCallRecord } from "./ToolCall.js";
import { ActionBar } from "./ActionBar.js";
import { ConfirmationItem, type ConfirmationRecord } from "./ConfirmationItem.js";
import { SlashCommandMenu } from "./SlashCommandMenu.js";
import { PersonaMenu } from "./PersonaMenu.js";
import { useSlashMenu } from "../hooks/useSlashMenu.js";
import { usePersonaMenu } from "../hooks/usePersonaMenu.js";
import { usePersonaSubcommandMenu } from "../hooks/usePersonaSubcommandMenu.js";
import { useSkillMenu } from "../hooks/useSkillMenu.js";
import { ALL_COMMANDS } from "../../core/commands.js";
import { streamResponse, streamInterview, type ToolConfirmAction, loadPersona, listPersonas, type Persona } from "../../core/chat.js";
import { createPersona, removePersona, getPersonaFilePath, saveInterviewPersona, extractPersonaFromLLMOutput, PERSONA_INTERVIEW_SYSTEM_PROMPT } from "../../core/persona.js";
import { loadSkill, listSkills, removeSkill, getSkillFilePath, saveSkill, generateSkillStarter, readSkillRaw, type Skill } from "../../core/skills.js";
import { getToolsDisplay } from "../../tools/index.js";
import type { ToolStatus } from "../../tools/index.js";

type ConversationItem =
  | { kind: "message"; data: ChatMessage }
  | { kind: "tool"; data: ToolCallRecord }
  | { kind: "confirmation"; data: ConfirmationRecord };

interface PersonaCreationState {
  name: string;
  interviewMessages: ChatMessage[];
}

interface AppProps {
  model: string;
  provider: string;
  system: string;
  persona?: Persona;
}

export function App({ model, provider, system, persona: initialPersona }: AppProps) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const columns = stdout?.columns ?? 80;

  const [items, setItems] = useState<ConversationItem[]>([]);
  const [clearKey, setClearKey] = useState(0);
  const [persona, setPersona] = useState<Persona | undefined>(initialPersona);

  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [personaCreation, setPersonaCreation] = useState<PersonaCreationState | null>(null);
  const personaCreationRef = useRef<PersonaCreationState | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<{
    name: string;
    input: Record<string, unknown>;
  } | null>(null);
  const confirmResolveRef = useRef<((v: ToolConfirmAction) => void) | null>(
    null,
  );
  const pendingConfirmRef = useRef<{ name: string; input: Record<string, unknown> } | null>(null);
  // Keep a ref in sync so the async callback always sees current messages
  const messagesRef = useRef<ChatMessage[]>([]);

  const [skillItems, setSkillItems] = useState<{ name: string; description?: string }[]>(() =>
    listSkills().map((name) => {
      try {
        const s = loadSkill(name);
        return { name, description: s.description };
      } catch {
        return { name };
      }
    })
  );

  const refreshSkills = useCallback(() => {
    setSkillItems(
      listSkills().map((name) => {
        try {
          const s = loadSkill(name);
          return { name, description: s.description };
        } catch {
          return { name };
        }
      })
    );
  }, []);

  const availableSkills = useMemo(() => skillItems, [skillItems]);

  const skillCommands = useMemo(
    () => availableSkills.map((s) => ({ name: s.name, description: s.description ?? "skill" })),
    [availableSkills]
  );

  const slashMenu = useSlashMenu(inputValue, skillCommands);
  const personaSubMenu = usePersonaSubcommandMenu(inputValue);

  const [personaItems] = useState(() =>
    listPersonas().map((name) => {
      try {
        const p = loadPersona(name);
        return { name, description: p.description };
      } catch {
        return { name };
      }
    })
  );
  const availablePersonas = useMemo(() => personaItems, [personaItems]);
  const personaMenu = usePersonaMenu(inputValue, availablePersonas);
  const skillMenu = useSkillMenu(inputValue, availableSkills);

  const onToolConfirm = useCallback(
    (
      name: string,
      input: Record<string, unknown>,
    ): Promise<ToolConfirmAction> =>
      new Promise((resolve) => {
        confirmResolveRef.current = resolve;
        pendingConfirmRef.current = { name, input };
        setPendingConfirm({ name, input });
      }),
    [],
  );

  const handleConfirm = useCallback((result: ToolConfirmAction) => {
    const pending = pendingConfirmRef.current;
    setPendingConfirm(null);
    if (pending) {
      const record: ConfirmationRecord = {
        name: pending.name,
        input: pending.input,
        action: result.action,
        text: "text" in result ? result.text : undefined,
      };
      setItems((prev) => [...prev, { kind: "confirmation", data: record }]);
    }
    confirmResolveRef.current?.(result);
    confirmResolveRef.current = null;
  }, []);

  const handleChange = useCallback(
    (value: string) => {
      slashMenu.handleInputChange(value, setInputValue);
    },
    [slashMenu],
  );

  const onToolCall = useCallback(
    (
      name: string,
      input: Record<string, unknown>,
      result: string,
      status: ToolStatus,
    ) => {
      setItems((prev) => [
        ...prev,
        { kind: "tool", data: { name, input, result, status } },
      ]);
      // Update history ref with tool interactions
      const assistantCall: ChatMessage = {
        role: "assistant",
        content: `[tool_use: ${name}]`, // Minimal representation for context
      };
      const toolResult: ChatMessage = {
        role: "assistant", // Using assistant/user roles as simple text for history
        content: `[tool_result: ${name}] ${result}`,
      };
      messagesRef.current = [...messagesRef.current, assistantCall, toolResult];
    },
    [],
  );

  const runInterviewTurn = useCallback(
    async (messages: ChatMessage[], personaName: string) => {
      const { text: reply } = await streamInterview(
        messages.map((m) => ({ role: m.role, content: m.content })),
        model,
        PERSONA_INTERVIEW_SYSTEM_PROMPT,
        provider,
        (token, isThinking) => {
          if (!isThinking) setStreamingContent((prev) => prev + token);
        },
      );

      if (reply) {
        const assistantMsg: ChatMessage = { role: "assistant", content: reply };
        setItems((prev) => [...prev, { kind: "message", data: assistantMsg }]);

        const extracted = extractPersonaFromLLMOutput(reply);
        if (extracted) {
          try {
            const filepath = saveInterviewPersona(personaName, extracted.raw);
            setPersona(extracted.persona);
            personaCreationRef.current = null;
            setPersonaCreation(null);
            setItems((prev) => [
              ...prev,
              {
                kind: "message",
                data: { role: "assistant", content: `Persona "${personaName}" created at ${filepath} and activated.` },
              },
            ]);
          } catch (err) {
            personaCreationRef.current = null;
            setPersonaCreation(null);
            setItems((prev) => [
              ...prev,
              {
                kind: "message",
                data: {
                  role: "assistant",
                  content: `Interview complete but failed to save: ${err instanceof Error ? err.message : String(err)}`,
                },
              },
            ]);
          }
        } else {
          const updated = [...messages, assistantMsg];
          personaCreationRef.current = { name: personaName, interviewMessages: updated };
          setPersonaCreation({ name: personaName, interviewMessages: updated });
        }
      }

      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, provider],
  );

  const runSkillGeneration = useCallback(
    async (name: string) => {
      const systemPrompt = `You are a skill prompt generator for an AI CLI tool. Given a skill name, output ONLY a concise prompt body (3–6 sentences) that will be prepended to the user's next message. The prompt should give the AI specific instructions for that task. Output nothing else — no markdown headers, no frontmatter, no explanation.`;
      let body = "";
      try {
        const { text } = await streamInterview(
          [{ role: "user", content: `Generate a skill prompt body for a skill named: ${name}` }],
          model,
          systemPrompt,
          provider,
          (token, isThinking) => {
            if (!isThinking) setStreamingContent((prev) => prev + token);
          },
        );
        body = text.trim();
      } catch {
        body = generateSkillStarter(name).split("---\n\n")[1]?.trim() ?? "";
      }

      if (!body) {
        body = generateSkillStarter(name).split("---\n\n")[1]?.trim() ?? `You are an expert. Apply your ${name} expertise to the user's request.`;
      }

      const firstLine = body.split("\n")[0] ?? `${name} skill.`;
      const content = `---\nname: ${name}\ndescription: >\n  ${firstLine}\n---\n\n${body}\n`;

      try {
        saveSkill(name, content);
        refreshSkills();
        const filePath = getSkillFilePath(name);
        setItems((prev) => [
          ...prev,
          {
            kind: "message",
            data: {
              role: "assistant",
              content: `Skill "${name}" created at ${filePath}\nInvoke with /${name}`,
            },
          },
        ]);
      } catch (err) {
        setItems((prev) => [
          ...prev,
          {
            kind: "message",
            data: {
              role: "assistant",
              content: `Failed to save skill: ${err instanceof Error ? err.message : String(err)}`,
            },
          },
        ]);
      }

      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, provider, refreshSkills],
  );

  const runSkillExecution = useCallback(
    async (skill: Skill, args: string) => {
      const effectiveContent = args ? `${skill.prompt}\n\n${args}` : skill.prompt;

      const displayMsg: ChatMessage = { role: "user", content: `/${skill.name}${args ? ` ${args}` : ""}` };
      setItems((prev) => [...prev, { kind: "message", data: displayMsg }]);

      const userMsg: ChatMessage = { role: "user", content: effectiveContent };
      messagesRef.current = [...messagesRef.current, userMsg];

      const apiMessages = messagesRef.current.map((m) => ({ role: m.role, content: m.content }));

      const { text: reply, thought } = await streamResponse(
        apiMessages,
        model,
        system,
        provider,
        (token, isThinking) => {
          if (isThinking) {
            setStreamingThought((prev) => prev + token);
          } else {
            setStreamingContent((prev) => prev + token);
          }
        },
        onToolCall,
        onToolConfirm,
        persona,
      );

      if (reply) {
        const assistantMsg: ChatMessage = { role: "assistant", content: reply, thought };
        messagesRef.current = [...messagesRef.current, assistantMsg];
        setItems((prev) => [...prev, { kind: "message", data: assistantMsg }]);
      }
      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, system, provider, persona, onToolCall, onToolConfirm],
  );

  const handleSlashCommand = useCallback(
    (commandName: string, args: string = "") => {
      switch (commandName) {
        case "exit":
          exit();
          break;
        case "clear":
          // Clear terminal immediately
          console.clear();
          process.stdout.write("\x1B[3J\x1B[H");

          messagesRef.current = [];
          setItems([
            {
              kind: "message",
              data: {
                role: "assistant",
                content: "Conversation history cleared.",
              },
            },
          ]);
          setClearKey((k) => k + 1);
          break;
        case "help": {
          const msg: ChatMessage = {
            role: "assistant",
            content: ALL_COMMANDS.map(
              (c) => `/${c.name} — ${c.description}`,
            ).join("\n"),
          };
          setItems((prev) => [...prev, { kind: "message", data: msg }]);
          break;
        }
        case "model": {
          const msg: ChatMessage = {
            role: "assistant",
            content: `Model: ${model}\nProvider: ${provider}`,
          };
          setItems((prev) => [...prev, { kind: "message", data: msg }]);
          break;
        }
        case "tools": {
          const msg: ChatMessage = {
            role: "assistant",
            content: getToolsDisplay(),
          };
          setItems((prev) => [...prev, { kind: "message", data: msg }]);
          break;
        }
        case "persona": {
          const parts = args.trim().split(/\s+/);
          const sub = parts[0]?.toLowerCase();
          const name = parts.slice(1).join(" ").trim();

          if (sub === "use") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /persona use <name>" } }]);
              break;
            }
            try {
              const next = loadPersona(name);
              setPersona(next);
              const msg: ChatMessage = {
                role: "assistant",
                content: `Persona switched to "${next.name}".${next.prompt ? `\n${next.prompt}` : ""}`,
              };
              setItems((prev) => [...prev, { kind: "message", data: msg }]);
            } catch (err) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: String(err instanceof Error ? err.message : err) } }]);
            }
          } else if (sub === "add") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /persona add <name>" } }]);
              break;
            }
            setItems((prev) => [
              ...prev,
              {
                kind: "message",
                data: { role: "assistant", content: `Starting persona interview for "${name}". Type /cancel to abort.` },
              },
            ]);
            const initialState: PersonaCreationState = { name, interviewMessages: [] };
            personaCreationRef.current = initialState;
            setPersonaCreation(initialState);
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runInterviewTurn([], name);
          } else if (sub === "edit") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /persona edit <name>" } }]);
              break;
            }
            try {
              const p = loadPersona(name);
              const filepath = getPersonaFilePath(name);
              const content = `# Persona: ${p.name}\n# File: ${filepath}\n\nname: ${p.name}\n${p.description !== undefined ? `description: "${p.description}"\n` : ""}prompt: |\n  ${p.prompt.replace(/\n/g, "\n  ")}`;
              const msg: ChatMessage = {
                role: "assistant",
                content: `Persona file for "${name}":\n\n${content}\n\nAsk me to make changes and I'll show you the updated YAML to save.`,
              };
              setItems((prev) => [...prev, { kind: "message", data: msg }]);
            } catch (err) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: String(err instanceof Error ? err.message : err) } }]);
            }
          } else if (sub === "remove") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /persona remove <name>" } }]);
              break;
            }
            try {
              removePersona(name);
              if (persona?.name === name) setPersona(undefined);
              const msg: ChatMessage = {
                role: "assistant",
                content: `Persona "${name}" removed.`,
              };
              setItems((prev) => [...prev, { kind: "message", data: msg }]);
            } catch (err) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: String(err instanceof Error ? err.message : err) } }]);
            }
          } else {
            // No subcommand or unknown — list personas
            const names = listPersonas();
            if (names.length === 0) {
              const msg: ChatMessage = {
                role: "assistant",
                content: `No personas found in ~/.ai-cli/personas/\n\nCreate one with: /persona add <name>`,
              };
              setItems((prev) => [...prev, { kind: "message", data: msg }]);
            } else {
              const lines = names.map((n) => {
                const star = persona?.name === n ? "* " : "  ";
                try {
                  const p = loadPersona(n);
                  const desc = p.description ?? (p.prompt ? p.prompt.split(".")[0] : "");
                  return `${star}${n}${desc ? ` — ${desc}` : ""}`;
                } catch {
                  return `${star}${n}`;
                }
              });
              const msg: ChatMessage = {
                role: "assistant",
                content: `Available personas:\n${lines.join("\n")}\n\nCommands: /persona use <name> | /persona add <name> | /persona edit <name> | /persona remove <name>`,
              };
              setItems((prev) => [...prev, { kind: "message", data: msg }]);
            }
          }
          break;
        }
        case "skill": {
          const parts = args.trim().split(/\s+/);
          const sub = parts[0]?.toLowerCase();
          const name = parts.slice(1).join(" ").trim();

          if (sub === "add") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /skill add <name>" } }]);
              break;
            }
            setItems((prev) => [
              ...prev,
              { kind: "message", data: { role: "assistant", content: `Generating skill "${name}"...` } },
            ]);
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runSkillGeneration(name);
          } else if (sub === "list" || !sub) {
            const names = listSkills();
            if (names.length === 0) {
              setItems((prev) => [
                ...prev,
                { kind: "message", data: { role: "assistant", content: `No skills found in ~/.ai-cli/skills/\n\nCreate one with: /skill add <name>` } },
              ]);
            } else {
              const lines = names.map((n) => {
                try {
                  const s = loadSkill(n);
                  const desc = s.description ?? s.prompt.split(".")[0];
                  return `  ${n}${desc ? ` — ${desc}` : ""}`;
                } catch {
                  return `  ${n}`;
                }
              });
              setItems((prev) => [
                ...prev,
                {
                  kind: "message",
                  data: {
                    role: "assistant",
                    content: `Available skills:\n${lines.join("\n")}\n\nInvoke with /<name> [args] or manage with /skill add|edit|remove <name>`,
                  },
                },
              ]);
            }
          } else if (sub === "edit") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /skill edit <name>" } }]);
              break;
            }
            try {
              const filepath = getSkillFilePath(name);
              const raw = readSkillRaw(name);
              setItems((prev) => [
                ...prev,
                {
                  kind: "message",
                  data: {
                    role: "assistant",
                    content: `Skill file for "${name}" (${filepath}):\n\n${raw}`,
                  },
                },
              ]);
            } catch (err) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: String(err instanceof Error ? err.message : err) } }]);
            }
          } else if (sub === "remove") {
            if (!name) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: "Usage: /skill remove <name>" } }]);
              break;
            }
            try {
              removeSkill(name);
              refreshSkills();
              setItems((prev) => [
                ...prev,
                { kind: "message", data: { role: "assistant", content: `Skill "${name}" removed.` } },
              ]);
            } catch (err) {
              setItems((prev) => [...prev, { kind: "message", data: { role: "assistant", content: String(err instanceof Error ? err.message : err) } }]);
            }
          } else {
            setItems((prev) => [
              ...prev,
              { kind: "message", data: { role: "assistant", content: "Usage: /skill add|list|edit|remove [name]" } },
            ]);
          }
          break;
        }
        default: {
          // Check if commandName matches a user-defined skill — execute immediately
          try {
            const skill = loadSkill(commandName);
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runSkillExecution(skill, args);
          } catch {
            // Unknown command — silently ignore (no error spam for mistyped commands)
          }
          break;
        }
      }
    },
    [exit, persona, runInterviewTurn, runSkillGeneration, runSkillExecution, refreshSkills],
  );

  useInput(
    (char, key) => {
      if (key.upArrow) {
        slashMenu.moveUp();
      } else if (key.downArrow) {
        slashMenu.moveDown(slashMenu.filteredCommands.length);
      } else if (key.escape) {
        slashMenu.close();
      } else if (key.tab) {
        const cmd = slashMenu.getSelectedCommand();
        if (cmd) {
          setInputValue("/" + cmd.name + " ");
          slashMenu.close();
        }
      } else if (key.return) {
        const cmd = slashMenu.getSelectedCommand();
        if (cmd) {
          handleSlashCommand(cmd.name);
          setInputValue("");
          slashMenu.close();
        }
      } else if (key.backspace || key.delete) {
        setInputValue((v) => v.slice(0, -1));
      } else if (char) {
        setInputValue((v) => v + char);
      }
    },
    { isActive: slashMenu.isOpen },
  );

  useInput(
    (char, key) => {
      if (key.upArrow) {
        personaSubMenu.moveUp();
      } else if (key.downArrow) {
        personaSubMenu.moveDown(personaSubMenu.filteredItems.length);
      } else if (key.escape) {
        personaSubMenu.close();
      } else if (key.tab) {
        const name = personaSubMenu.getSelectedName();
        if (name) {
          setInputValue(`/persona ${name} `);
        }
      } else if (key.return) {
        const name = personaSubMenu.getSelectedName();
        if (name) {
          setInputValue(`/persona ${name} `);
        }
      } else if (key.backspace || key.delete) {
        setInputValue((v) => v.slice(0, -1));
      } else if (char) {
        setInputValue((v) => v + char);
      }
    },
    { isActive: personaSubMenu.isOpen },
  );

  useInput(
    (char, key) => {
      if (key.upArrow) {
        personaMenu.moveUp();
      } else if (key.downArrow) {
        personaMenu.moveDown(personaMenu.filteredItems.length);
      } else if (key.escape) {
        personaMenu.close();
      } else if (key.tab) {
        const name = personaMenu.getSelectedName();
        const subMatch = inputValue.match(/^\/persona\s+(use|edit|remove)\s/i);
        const sub = subMatch?.[1]?.toLowerCase() ?? "use";
        if (name) {
          setInputValue(`/persona ${sub} ${name}`);
        }
      } else if (key.return) {
        const name = personaMenu.getSelectedName();
        if (name) {
          const subMatch = inputValue.match(/^\/persona\s+(use|edit|remove)\s/i);
          const sub = subMatch?.[1]?.toLowerCase() ?? "use";
          handleSlashCommand("persona", `${sub} ${name}`);
          setInputValue("");
        }
      } else if (key.backspace || key.delete) {
        setInputValue((v) => v.slice(0, -1));
      } else if (char) {
        setInputValue((v) => v + char);
      }
    },
    { isActive: personaMenu.isOpen },
  );

  useInput(
    (char, key) => {
      if (key.upArrow) {
        skillMenu.moveUp();
      } else if (key.downArrow) {
        skillMenu.moveDown(skillMenu.filteredItems.length);
      } else if (key.escape) {
        skillMenu.close();
      } else if (key.tab) {
        const name = skillMenu.getSelectedName();
        const subMatch = inputValue.match(/^\/skill\s+(edit|remove)\s/i);
        const sub = subMatch?.[1]?.toLowerCase() ?? "edit";
        if (name) {
          setInputValue(`/skill ${sub} ${name}`);
        }
      } else if (key.return) {
        const name = skillMenu.getSelectedName();
        if (name) {
          const subMatch = inputValue.match(/^\/skill\s+(edit|remove)\s/i);
          const sub = subMatch?.[1]?.toLowerCase() ?? "edit";
          handleSlashCommand("skill", `${sub} ${name}`);
          setInputValue("");
        }
      } else if (key.backspace || key.delete) {
        setInputValue((v) => v.slice(0, -1));
      } else if (char) {
        setInputValue((v) => v + char);
      }
    },
    { isActive: skillMenu.isOpen },
  );

  const handleSubmit = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;

      if (personaCreationRef.current) {
        const { name, interviewMessages } = personaCreationRef.current;

        if (trimmed === "/cancel") {
          personaCreationRef.current = null;
          setPersonaCreation(null);
          setInputValue("");
          setItems((prev) => [
            ...prev,
            { kind: "message", data: { role: "user", content: "/cancel" } },
            { kind: "message", data: { role: "assistant", content: "Persona interview cancelled." } },
          ]);
          return;
        }

        setInputValue("");
        setIsLoading(true);
        setStreamingContent("");
        setStreamingThought("");

        const userMsg: ChatMessage = { role: "user", content: trimmed };
        setItems((prev) => [...prev, { kind: "message", data: userMsg }]);

        const updated = [...interviewMessages, userMsg];
        personaCreationRef.current = { name, interviewMessages: updated };
        setPersonaCreation({ name, interviewMessages: updated });

        void runInterviewTurn(updated, name);
        return;
      }

      if (trimmed.startsWith("/")) {
        const parts = trimmed.slice(1).split(" ");
        const commandName = parts[0].toLowerCase();
        const args = parts.slice(1).join(" ");
        handleSlashCommand(commandName, args);
        setInputValue("");
        return;
      }

      if (trimmed.toLowerCase() === "exit") {
        exit();
        return;
      }

      setInputValue("");
      setIsLoading(true);
      setStreamingContent("");
      setStreamingThought("");

      // Display what the user typed
      const displayMsg: ChatMessage = { role: "user", content: trimmed };
      setItems((prev) => [...prev, { kind: "message", data: displayMsg }]);

      const userMsg: ChatMessage = { role: "user", content: trimmed };
      messagesRef.current = [...messagesRef.current, userMsg];

      const apiMessages = messagesRef.current.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const { text: reply, thought } = await streamResponse(
        apiMessages,
        model,
        system,
        provider,
        (token, isThinking) => {
          if (isThinking) {
            setStreamingThought((prev) => prev + token);
          } else {
            setStreamingContent((prev) => prev + token);
          }
        },
        onToolCall,
        onToolConfirm,
        persona,
      );

      if (reply) {
        const assistantMsg: ChatMessage = {
          role: "assistant",
          content: reply,
          thought,
        };
        messagesRef.current = [...messagesRef.current, assistantMsg];
        setItems((prev) => [...prev, { kind: "message", data: assistantMsg }]);
      }
      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, system, provider, persona, exit, onToolConfirm, handleSlashCommand, onToolCall, runInterviewTurn],
  );

  return (
    <Box key={clearKey} flexDirection="column" width={columns}>
      <Static items={items}>
        {(item, i) =>
          item.kind === "message" ? (
            <Message key={i} message={item.data} />
          ) : item.kind === "tool" ? (
            <ToolCall key={i} record={item.data} />
          ) : (
            <ConfirmationItem key={i} record={item.data} />
          )
        }
      </Static>
      {isLoading && (
        <StreamingMessage
          content={streamingContent}
          thought={streamingThought}
        />
      )}
      <ActionBar
        pendingConfirm={pendingConfirm}
        onConfirm={handleConfirm}
        inputValue={inputValue}
        onChange={handleChange}
        onSubmit={handleSubmit}
        isLoading={isLoading}
        suppressTextInput={slashMenu.isOpen || personaSubMenu.isOpen || personaMenu.isOpen || skillMenu.isOpen}
      />
      {slashMenu.isOpen ? (
        <SlashCommandMenu
          commands={slashMenu.filteredCommands}
          selectedIndex={slashMenu.selectedIndex}
        />
      ) : personaSubMenu.isOpen ? (
        <PersonaMenu
          items={personaSubMenu.filteredItems}
          selectedIndex={personaSubMenu.selectedIndex}
        />
      ) : personaMenu.isOpen ? (
        <PersonaMenu
          items={personaMenu.filteredItems}
          selectedIndex={personaMenu.selectedIndex}
        />
      ) : skillMenu.isOpen ? (
        <PersonaMenu
          items={skillMenu.filteredItems}
          selectedIndex={skillMenu.selectedIndex}
        />
      ) : personaCreation ? (
        <InterviewModeBar name={personaCreation.name} />
      ) : (
        <InfoBar model={model} provider={provider} persona={persona?.name} />
      )}
    </Box>
  );
}
