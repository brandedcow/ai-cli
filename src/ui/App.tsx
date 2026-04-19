import React, { useState, useCallback, useRef } from "react";
import { Box, Static, useApp, useInput } from "ink";
import { InfoBar } from "./InfoBar.js";
import { Message, StreamingMessage, type ChatMessage } from "./Message.js";
import { ToolCall, type ToolCallRecord } from "./ToolCall.js";
import { ActionBar } from "./ActionBar.js";
import { ConfirmationItem, type ConfirmationRecord } from "./ConfirmationItem.js";
import { SlashCommandMenu } from "./SlashCommandMenu.js";
import { useSlashMenu } from "./hooks/useSlashMenu.js";
import { ALL_COMMANDS } from "./slashCommands.js";
import { streamResponse, type ToolConfirmAction } from "../chat.js";
import type { ToolStatus } from "../tools.js";

type ConversationItem =
  | { kind: "message"; data: ChatMessage }
  | { kind: "tool"; data: ToolCallRecord }
  | { kind: "confirmation"; data: ConfirmationRecord };

interface AppProps {
  model: string;
  provider: string;
  system: string;
}

export function App({ model, provider, system }: AppProps) {
  const { exit } = useApp();
  const [items, setItems] = useState<ConversationItem[]>([]);
  const [clearKey, setClearKey] = useState(0);

  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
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

  const handleSlashCommand = useCallback(
    (commandName: string) => {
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
        default:
          break;
      }
    },
    [exit, model, provider],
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

  const handleSubmit = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;

      if (trimmed.startsWith("/")) {
        const commandName = trimmed.slice(1).split(" ")[0].toLowerCase();
        handleSlashCommand(commandName);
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
    [model, system, provider, exit, onToolConfirm, handleSlashCommand, onToolCall],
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
        suppressTextInput={slashMenu.isOpen}
      />
      {slashMenu.isOpen ? (
        <SlashCommandMenu
          commands={slashMenu.filteredCommands}
          selectedIndex={slashMenu.selectedIndex}
        />
      ) : (
        <InfoBar model={model} provider={provider} />
      )}
    </Box>
  );
}
