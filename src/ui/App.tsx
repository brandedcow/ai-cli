import React, { useState, useCallback, useRef, useMemo } from "react";
import { Box, Static, useApp, useInput } from "ink";
import { InfoBar, InterviewModeBar } from "./InfoBar.js";
import { Message, StreamingMessage, type ChatMessage } from "./Message.js";
import { ToolCall, type ToolCallRecord } from "./ToolCall.js";
import { ActionBar } from "./ActionBar.js";
import { ConfirmationItem, type ConfirmationRecord } from "./ConfirmationItem.js";
import { SlashCommandMenu } from "./SlashCommandMenu.js";
import { PersonaMenu } from "./PersonaMenu.js";
import { useSlashMenu } from "./hooks/useSlashMenu.js";
import { usePersonaMenu } from "./hooks/usePersonaMenu.js";
import { usePersonaSubcommandMenu } from "./hooks/usePersonaSubcommandMenu.js";
import { ALL_COMMANDS } from "./slashCommands.js";
import { streamResponse, streamInterview, type ToolConfirmAction, loadPersona, listPersonas, type Persona } from "../chat.js";
import { createPersona, removePersona, getPersonaFilePath, saveInterviewPersona, extractPersonaFromLLMOutput, PERSONA_INTERVIEW_SYSTEM_PROMPT } from "../persona.js";
import { getToolsDisplay } from "../tools.js";
import type { ToolStatus } from "../tools.js";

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

  const slashMenu = useSlashMenu(inputValue);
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
        default:
          break;
      }
    },
    [exit, model, provider, persona, runInterviewTurn],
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

      const userMsg: ChatMessage = { role: "user", content: trimmed };
      messagesRef.current = [...messagesRef.current, userMsg];
      setItems((prev) => [...prev, { kind: "message", data: userMsg }]);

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
    <Box key={clearKey} flexDirection="column">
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
        suppressTextInput={slashMenu.isOpen || personaSubMenu.isOpen || personaMenu.isOpen}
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
      ) : personaCreation ? (
        <InterviewModeBar name={personaCreation.name} />
      ) : (
        <InfoBar model={model} provider={provider} persona={persona?.name} />
      )}
    </Box>
  );
}
