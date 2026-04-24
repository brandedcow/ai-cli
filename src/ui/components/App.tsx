import React, { useState, useCallback, useRef, useMemo, useEffect } from "react";
import { readFileSync } from "fs";
import { resolve } from "path";
import { Box, useApp, useInput, useStdout } from "ink";
import { InfoBar, InterviewModeBar } from "./InfoBar.js";
import { StreamingMessage, type ChatMessage } from "./Message.js";
import { ActionBar } from "./ActionBar.js";
import { EventRenderer } from "./EventRenderer.js";
import { SlashCommandMenu } from "./SlashCommandMenu.js";
import { PersonaMenu } from "./PersonaMenu.js";
import { ContextMenu, CONTEXT_MENU_ROW_COUNT } from "./ContextMenu.js";
import { FileMenu } from "./FileMenu.js";
import { useSlashMenu } from "../hooks/useSlashMenu.js";
import { usePersonaMenu } from "../hooks/usePersonaMenu.js";
import { usePersonaSubcommandMenu } from "../hooks/usePersonaSubcommandMenu.js";
import { useSkillMenu } from "../hooks/useSkillMenu.js";
import { useContextMenu } from "../hooks/useContextMenu.js";
import { useFileMenu } from "../hooks/useFileMenu.js";
import { ALL_COMMANDS } from "../../core/commands.js";
import { streamResponse, streamInterview, type ToolConfirmAction, loadPersona, listPersonas, type Persona } from "../../core/chat.js";
import { ContextManager, type ContextUsage, type SegmentKey } from "../../core/context.js";
import { createPersona, removePersona, getPersonaFilePath, saveInterviewPersona, extractPersonaFromLLMOutput, PERSONA_INTERVIEW_SYSTEM_PROMPT } from "../../core/persona.js";
import { loadSkill, listSkills, removeSkill, getSkillFilePath, saveSkill, generateSkillStarter, readSkillRaw, type Skill } from "../../core/skills.js";
import { getToolsDisplay } from "../../tools/index.js";
import { inferLanguage } from "../../utils/files.js";
import type { ToolStatus } from "../../tools/index.js";
import type { AppEvent } from "../../types/events.js";
import type { ProviderMessage } from "../../providers/types.js";

interface PersonaCreationState {
  name: string;
  interviewMessages: ChatMessage[];
}

interface AppProps {
  model: string;
  provider: string;
  persona?: Persona;
  contextManager: ContextManager;
}

export function App({ model, provider, persona: initialPersona, contextManager }: AppProps) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const columns = stdout?.columns ?? 80;

  const [events, setEvents] = useState<AppEvent[]>([]);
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
  // Holds the full provider-native message history for LLM context across turns.
  const llmMessagesRef = useRef<ProviderMessage[]>([]);

  // Cancel support
  const abortControllerRef = useRef<AbortController | null>(null);
  const eventsSnapshotRef = useRef<number>(0);
  const llmSnapshotRef = useRef<ProviderMessage[]>([]);
  const inputSnapshotRef = useRef<string>("");

  // Context management
  const contextManagerRef = useRef<ContextManager>(contextManager);
  const [contextUsage, setContextUsage] = useState<ContextUsage>(() =>
    contextManager.getUsage([])
  );
  const [trimInputActive, setTrimInputActive] = useState(false);
  const [trimInputValue, setTrimInputValue] = useState("");
  const contextMenu = useContextMenu();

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

  // Refresh context usage at turn boundaries (after streaming ends)
  useEffect(() => {
    if (!isLoading) {
      setContextUsage(contextManagerRef.current.getUsage(llmMessagesRef.current));
    }
  }, [isLoading]);

  const availableSkills = useMemo(() => skillItems, [skillItems]);

  const skillCommands = useMemo(
    () => availableSkills.map((s) => ({ name: s.name, description: s.description ?? "skill" })),
    [availableSkills]
  );

  const slashMenu = useSlashMenu(inputValue, skillCommands);
  const fileMenu = useFileMenu(inputValue);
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
      setEvents((prev) => [
        ...prev,
        {
          type: "confirmation",
          name: pending.name,
          input: pending.input,
          action: result.action,
          text: "text" in result ? result.text : undefined,
        },
      ]);
    }
    confirmResolveRef.current?.(result);
    confirmResolveRef.current = null;
  }, []);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    confirmResolveRef.current?.({ action: "decline" });
    confirmResolveRef.current = null;
    pendingConfirmRef.current = null;
    setEvents((prev) => prev.slice(0, eventsSnapshotRef.current));
    llmMessagesRef.current = llmSnapshotRef.current;
    setInputValue(inputSnapshotRef.current);
    setStreamingContent("");
    setStreamingThought("");
    setIsLoading(false);
    setPendingConfirm(null);
    personaCreationRef.current = null;
    setPersonaCreation(null);
  }, []);

  const handleChange = useCallback(
    (value: string) => {
      if (value.includes("@")) {
        fileMenu.handleInputChange(value, setInputValue);
      } else {
        slashMenu.handleInputChange(value, setInputValue);
      }
    },
    [slashMenu, fileMenu],
  );

  const onToolCall = useCallback(
    (
      name: string,
      input: Record<string, unknown>,
      result: string,
      status: ToolStatus,
    ) => {
      setEvents((prev) => [
        ...prev,
        { type: "tool_call", name, input, result, status },
      ]);
    },
    [],
  );

  const onAssistantTurn = useCallback((thought: string, text: string) => {
    // Commit the intermediate turn's content before tools run, then clear streaming state.
    setStreamingContent("");
    setStreamingThought("");
    if (thought) setEvents((prev) => [...prev, { type: "thinking", text: thought }]);
    if (text) setEvents((prev) => [...prev, { type: "assistant", text }]);
  }, []);

  const runInterviewTurn = useCallback(
    async (messages: ChatMessage[], personaName: string, signal?: AbortSignal) => {
      const { text: reply } = await streamInterview(
        messages.map((m) => ({ role: m.role, content: m.content })),
        model,
        PERSONA_INTERVIEW_SYSTEM_PROMPT,
        provider,
        (token, isThinking) => {
          if (!isThinking) setStreamingContent((prev) => prev + token);
        },
        signal,
      );

      if (signal?.aborted) return;

      if (reply) {
        const assistantMsg: ChatMessage = { role: "assistant", content: reply };
        setEvents((prev) => [...prev, { type: "assistant", text: reply }]);

        const extracted = extractPersonaFromLLMOutput(reply);
        if (extracted) {
          try {
            const filepath = saveInterviewPersona(personaName, extracted.raw);
            setPersona(extracted.persona);
            personaCreationRef.current = null;
            setPersonaCreation(null);
            setEvents((prev) => [
              ...prev,
              { type: "assistant", text: `Persona "${personaName}" created at ${filepath} and activated.` },
            ]);
          } catch (err) {
            personaCreationRef.current = null;
            setPersonaCreation(null);
            setEvents((prev) => [
              ...prev,
              { type: "assistant", text: `Interview complete but failed to save: ${err instanceof Error ? err.message : String(err)}` },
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
    async (name: string, signal?: AbortSignal) => {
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
          signal,
        );
        if (signal?.aborted) return;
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
        setEvents((prev) => [
          ...prev,
          { type: "assistant", text: `Skill "${name}" created at ${filePath}\nInvoke with /${name}` },
        ]);
      } catch (err) {
        setEvents((prev) => [
          ...prev,
          { type: "assistant", text: `Failed to save skill: ${err instanceof Error ? err.message : String(err)}` },
        ]);
      }

      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, provider, refreshSkills],
  );

  const runSkillExecution = useCallback(
    async (skill: Skill, args: string, signal?: AbortSignal) => {
      const effectiveContent = args ? `${skill.prompt}\n\n${args}` : skill.prompt;

      setEvents((prev) => [...prev, { type: "user", text: `/${skill.name}${args ? ` ${args}` : ""}` }]);

      llmMessagesRef.current = [...llmMessagesRef.current, { role: "user", content: effectiveContent }];

      const { text: reply, thought, messages: updatedMessages } = await streamResponse(
        llmMessagesRef.current,
        model,
        contextManagerRef.current.buildSystemPrompt(),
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
        onAssistantTurn,
        signal,
      );

      if (signal?.aborted) return;

      llmMessagesRef.current = updatedMessages;
      if (reply) {
        if (thought) setEvents((prev) => [...prev, { type: "thinking", text: thought }]);
        setEvents((prev) => [...prev, { type: "assistant", text: reply }]);
      }
      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, provider, onToolCall, onToolConfirm],
  );

  const expandFileRefs = useCallback((text: string): string => {
    return text.replace(/@([^\s@]+)/g, (match, filePath: string) => {
      try {
        const abs = resolve(process.cwd(), filePath);
        const content = readFileSync(abs, "utf8");
        const lang = inferLanguage(filePath);
        return `[file: ${filePath}]\n\`\`\`${lang}\n${content}\n\`\`\``;
      } catch {
        return match;
      }
    });
  }, []);

  const handleSlashCommand = useCallback(
    (commandName: string, args: string = "") => {
      const pushMsg = (text: string) =>
        setEvents((prev) => [...prev, { type: "assistant", text }]);

      switch (commandName) {
        case "exit":
          exit();
          break;
        case "clear":
          console.clear();
          process.stdout.write("\x1B[3J\x1B[H");
          llmMessagesRef.current = [];
          setContextUsage(contextManagerRef.current.getUsage([]));
          setEvents([{ type: "assistant", text: "Conversation history cleared." }]);
          break;
        case "context":
          if (!isLoading) contextMenu.open();
          break;
        case "help":
          pushMsg(ALL_COMMANDS.map((c) => `/${c.name} — ${c.description}`).join("\n"));
          break;
        case "model":
          pushMsg(`Model: ${model}\nProvider: ${provider}`);
          break;
        case "tools":
          pushMsg(getToolsDisplay());
          break;
        case "persona": {
          const parts = args.trim().split(/\s+/);
          const sub = parts[0]?.toLowerCase();
          const name = parts.slice(1).join(" ").trim();

          if (sub === "use") {
            if (!name) { pushMsg("Usage: /persona use <name>"); break; }
            try {
              const next = loadPersona(name);
              setPersona(next);
              contextManagerRef.current.updatePersona(next);
              setContextUsage(contextManagerRef.current.getUsage(llmMessagesRef.current));
              pushMsg(`Persona switched to "${next.name}".${next.prompt ? `\n${next.prompt}` : ""}`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else if (sub === "add") {
            if (!name) { pushMsg("Usage: /persona add <name>"); break; }
            pushMsg(`Starting persona interview for "${name}". Type /cancel to abort.`);
            const initialState: PersonaCreationState = { name, interviewMessages: [] };
            personaCreationRef.current = initialState;
            setPersonaCreation(initialState);
            eventsSnapshotRef.current = events.length + 1; // +1 for the pushMsg event
            llmSnapshotRef.current = [...llmMessagesRef.current];
            inputSnapshotRef.current = "";
            abortControllerRef.current = new AbortController();
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runInterviewTurn([], name, abortControllerRef.current.signal);
          } else if (sub === "edit") {
            if (!name) { pushMsg("Usage: /persona edit <name>"); break; }
            try {
              const p = loadPersona(name);
              const filepath = getPersonaFilePath(name);
              const content = `# Persona: ${p.name}\n# File: ${filepath}\n\nname: ${p.name}\n${p.description !== undefined ? `description: "${p.description}"\n` : ""}prompt: |\n  ${p.prompt.replace(/\n/g, "\n  ")}`;
              pushMsg(`Persona file for "${name}":\n\n${content}\n\nAsk me to make changes and I'll show you the updated YAML to save.`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else if (sub === "remove") {
            if (!name) { pushMsg("Usage: /persona remove <name>"); break; }
            try {
              removePersona(name);
              if (persona?.name === name) {
                setPersona(undefined);
                contextManagerRef.current.updatePersona(undefined);
                setContextUsage(contextManagerRef.current.getUsage(llmMessagesRef.current));
              }
              pushMsg(`Persona "${name}" removed.`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else {
            const names = listPersonas();
            if (names.length === 0) {
              pushMsg(`No personas found in ~/.ai-cli/personas/\n\nCreate one with: /persona add <name>`);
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
              pushMsg(`Available personas:\n${lines.join("\n")}\n\nCommands: /persona use <name> | /persona add <name> | /persona edit <name> | /persona remove <name>`);
            }
          }
          break;
        }
        case "skill": {
          const parts = args.trim().split(/\s+/);
          const sub = parts[0]?.toLowerCase();
          const name = parts.slice(1).join(" ").trim();

          if (sub === "add") {
            if (!name) { pushMsg("Usage: /skill add <name>"); break; }
            pushMsg(`Generating skill "${name}"...`);
            eventsSnapshotRef.current = events.length + 1; // +1 for the pushMsg event
            llmSnapshotRef.current = [...llmMessagesRef.current];
            inputSnapshotRef.current = "";
            abortControllerRef.current = new AbortController();
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runSkillGeneration(name, abortControllerRef.current.signal);
          } else if (sub === "list" || !sub) {
            const names = listSkills();
            if (names.length === 0) {
              pushMsg(`No skills found in ~/.ai-cli/skills/\n\nCreate one with: /skill add <name>`);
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
              pushMsg(`Available skills:\n${lines.join("\n")}\n\nInvoke with /<name> [args] or manage with /skill add|edit|remove <name>`);
            }
          } else if (sub === "edit") {
            if (!name) { pushMsg("Usage: /skill edit <name>"); break; }
            try {
              const filepath = getSkillFilePath(name);
              const raw = readSkillRaw(name);
              pushMsg(`Skill file for "${name}" (${filepath}):\n\n${raw}`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else if (sub === "remove") {
            if (!name) { pushMsg("Usage: /skill remove <name>"); break; }
            try {
              removeSkill(name);
              refreshSkills();
              pushMsg(`Skill "${name}" removed.`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else {
            pushMsg("Usage: /skill add|list|edit|remove [name]");
          }
          break;
        }
        default: {
          // Check if commandName matches a user-defined skill — execute immediately
          try {
            const skill = loadSkill(commandName);
            eventsSnapshotRef.current = events.length;
            llmSnapshotRef.current = [...llmMessagesRef.current];
            inputSnapshotRef.current = "";
            abortControllerRef.current = new AbortController();
            setIsLoading(true);
            setStreamingContent("");
            setStreamingThought("");
            void runSkillExecution(skill, args, abortControllerRef.current.signal);
          } catch {
            // Unknown command — silently ignore (no error spam for mistyped commands)
          }
          break;
        }
      }
    },
    [exit, persona, isLoading, contextMenu, runInterviewTurn, runSkillGeneration, runSkillExecution, refreshSkills, events],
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
        fileMenu.moveUp();
      } else if (key.downArrow) {
        fileMenu.moveDown(fileMenu.filteredFiles.length);
      } else if (key.escape) {
        setInputValue((v) => fileMenu.cancelAtQuery(v));
        fileMenu.close();
      } else if (key.tab || key.return) {
        const file = fileMenu.getSelectedFile();
        if (file) {
          setInputValue((v) => fileMenu.replaceAtQuery(v, file));
          fileMenu.close();
        }
      } else if (key.backspace || key.delete) {
        setInputValue((v) => {
          const next = v.slice(0, -1);
          fileMenu.handleInputChange(next, () => {});
          return next;
        });
      } else if (char) {
        setInputValue((v) => {
          const next = v + char;
          fileMenu.handleInputChange(next, () => {});
          return next;
        });
      }
    },
    { isActive: fileMenu.isOpen },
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

  useInput(
    (char, key) => {
      if (trimInputActive) {
        if (key.return) {
          const n = parseInt(trimInputValue, 10);
          if (!isNaN(n) && n > 0) {
            llmMessagesRef.current = contextManagerRef.current.trimHistory(
              llmMessagesRef.current,
              n
            );
            setEvents((prev) => [...prev, { type: "context_trim", keepLast: n }]);
            setContextUsage(contextManagerRef.current.getUsage(llmMessagesRef.current));
          }
          setTrimInputActive(false);
          setTrimInputValue("");
          contextMenu.close();
        } else if (key.escape) {
          setTrimInputActive(false);
          setTrimInputValue("");
        } else if (key.backspace || key.delete) {
          setTrimInputValue((v) => v.slice(0, -1));
        } else if (char && /\d/.test(char)) {
          setTrimInputValue((v) => v + char);
        }
        return;
      }

      if (key.upArrow) {
        contextMenu.moveUp();
      } else if (key.downArrow) {
        contextMenu.moveDown(CONTEXT_MENU_ROW_COUNT);
      } else if (key.escape) {
        contextMenu.close();
      } else if (char === " ") {
        const segKeys: Array<SegmentKey> = ["claudeMd", "persona", "tools"];
        const seg = segKeys[contextMenu.selectedIndex];
        if (seg) {
          contextManagerRef.current.toggleSegment(seg);
          setContextUsage(contextManagerRef.current.getUsage(llmMessagesRef.current));
        }
      } else if (key.return) {
        if (contextMenu.selectedIndex === 3) {
          setTrimInputActive(true);
          setTrimInputValue("");
        }
      }
    },
    { isActive: contextMenu.isOpen },
  );

  useInput(
    (_char, key) => {
      if (key.escape && isLoading) {
        handleCancel();
      }
    },
    { isActive: !slashMenu.isOpen && !fileMenu.isOpen && !personaSubMenu.isOpen && !personaMenu.isOpen && !skillMenu.isOpen && !contextMenu.isOpen },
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
          setEvents((prev) => [
            ...prev,
            { type: "user", text: "/cancel" },
            { type: "assistant", text: "Persona interview cancelled." },
          ]);
          return;
        }

        eventsSnapshotRef.current = events.length;
        llmSnapshotRef.current = [...llmMessagesRef.current];
        inputSnapshotRef.current = trimmed;
        abortControllerRef.current = new AbortController();

        setInputValue("");
        setIsLoading(true);
        setStreamingContent("");
        setStreamingThought("");

        const userMsg: ChatMessage = { role: "user", content: trimmed };
        setEvents((prev) => [...prev, { type: "user", text: trimmed }]);

        const updated = [...interviewMessages, userMsg];
        personaCreationRef.current = { name, interviewMessages: updated };
        setPersonaCreation({ name, interviewMessages: updated });

        void runInterviewTurn(updated, name, abortControllerRef.current.signal);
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

      eventsSnapshotRef.current = events.length;
      llmSnapshotRef.current = [...llmMessagesRef.current];
      inputSnapshotRef.current = trimmed;
      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      setInputValue("");
      setIsLoading(true);
      setStreamingContent("");
      setStreamingThought("");

      const expanded = expandFileRefs(trimmed);
      setEvents((prev) => [...prev, { type: "user", text: trimmed }]);
      llmMessagesRef.current = [...llmMessagesRef.current, { role: "user", content: expanded }];

      const { text: reply, thought, messages: updatedMessages } = await streamResponse(
        llmMessagesRef.current,
        model,
        contextManagerRef.current.buildSystemPrompt(),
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
        onAssistantTurn,
        signal,
      );

      if (signal.aborted) return;

      llmMessagesRef.current = updatedMessages;
      if (reply) {
        if (thought) setEvents((prev) => [...prev, { type: "thinking", text: thought }]);
        setEvents((prev) => [...prev, { type: "assistant", text: reply }]);
      }
      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, provider, exit, onToolConfirm, handleSlashCommand, onToolCall, onAssistantTurn, runInterviewTurn, expandFileRefs, events.length],
  );

  return (
    <Box flexDirection="column" width={columns}>
      <Box flexDirection="column">
        {events.slice(-30).map((event, i) => (
          <EventRenderer key={events.length - Math.min(events.length, 30) + i} event={event} />
        ))}
      </Box>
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
        suppressTextInput={slashMenu.isOpen || fileMenu.isOpen || personaSubMenu.isOpen || personaMenu.isOpen || skillMenu.isOpen || contextMenu.isOpen}
      />
      {slashMenu.isOpen ? (
        <SlashCommandMenu
          commands={slashMenu.filteredCommands}
          selectedIndex={slashMenu.selectedIndex}
        />
      ) : fileMenu.isOpen ? (
        <FileMenu
          files={fileMenu.filteredFiles}
          selectedIndex={fileMenu.selectedIndex}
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
      ) : contextMenu.isOpen ? (
        <ContextMenu
          usage={contextUsage}
          selectedIndex={contextMenu.selectedIndex}
          trimInputActive={trimInputActive}
          trimInputValue={trimInputValue}
        />
      ) : personaCreation ? (
        <InterviewModeBar name={personaCreation.name} />
      ) : (
        <InfoBar
          model={model}
          persona={persona?.name}
          usage={contextUsage}
        />
      )}
    </Box>
  );
}
