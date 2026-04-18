import React, { useState, useCallback, useRef } from "react";
import { Box, Static, useApp } from "ink";
import { InfoBar } from "./InfoBar.js";
import { Message, StreamingMessage, type ChatMessage } from "./Message.js";
import { ToolCall, type ToolCallRecord } from "./ToolCall.js";
import { ConfirmBar } from "./ConfirmBar.js";
import { FileWriteConfirmBar } from "./FileWriteConfirmBar.js";
import { InputBar } from "./InputBar.js";
import { streamResponse, type ToolConfirmAction } from "../chat.js";

type ConversationItem =
  | { kind: "message"; data: ChatMessage }
  | { kind: "tool"; data: ToolCallRecord };

interface AppProps {
  model: string;
  provider: string;
  system: string;
}

export function App({ model, provider, system }: AppProps) {
  const { exit } = useApp();
  const [items, setItems] = useState<ConversationItem[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<{
    name: string;
    input: Record<string, unknown>;
  } | null>(null);
  const confirmResolveRef = useRef<((v: ToolConfirmAction) => void) | null>(null);
  // Keep a ref in sync so the async callback always sees current messages
  const messagesRef = useRef<ChatMessage[]>([]);

  const onToolConfirm = useCallback(
    (name: string, input: Record<string, unknown>): Promise<ToolConfirmAction> =>
      new Promise((resolve) => {
        confirmResolveRef.current = resolve;
        setPendingConfirm({ name, input });
      }),
    []
  );

  const handleConfirm = useCallback((result: ToolConfirmAction) => {
    setPendingConfirm(null);
    confirmResolveRef.current?.(result);
    confirmResolveRef.current = null;
  }, []);

  const handleSubmit = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      if (trimmed.toLowerCase() === "exit") {
        exit();
        return;
      }

      setInputValue("");
      setIsLoading(true);
      setStreamingContent("");
      setStreamingThought("");

      const userMsg: ChatMessage = { role: "user", content: trimmed };
      const newMessages = [...messagesRef.current, userMsg];
      messagesRef.current = newMessages;
      setItems((prev) => [...prev, { kind: "message", data: userMsg }]);

      const apiMessages = newMessages.map((m) => ({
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
        (name, input, result, status) => {
          setItems((prev) => [
            ...prev,
            { kind: "tool", data: { name, input, result, status } },
          ]);
        },
        onToolConfirm,
      );

      const assistantMsg: ChatMessage = { role: "assistant", content: reply, thought };
      messagesRef.current = [...newMessages, assistantMsg];
      setItems((prev) => [...prev, { kind: "message", data: assistantMsg }]);
      setStreamingContent("");
      setStreamingThought("");
      setIsLoading(false);
    },
    [model, system, provider, exit, onToolConfirm],
  );

  return (
    <Box flexDirection="column">
      <Static items={items}>
        {(item, i) =>
          item.kind === "message" ? (
            <Message key={i} message={item.data} />
          ) : (
            <ToolCall key={i} record={item.data} />
          )
        }
      </Static>
      {isLoading && <StreamingMessage content={streamingContent} thought={streamingThought} />}
      {pendingConfirm &&
        pendingConfirm.name === "file_manager" &&
        pendingConfirm.input.operation === "write" ? (
        <FileWriteConfirmBar
          path={pendingConfirm.input.path as string}
          content={(pendingConfirm.input.content as string) ?? ""}
          onConfirm={handleConfirm}
        />
      ) : pendingConfirm ? (
        <ConfirmBar
          name={pendingConfirm.name}
          input={pendingConfirm.input}
          onConfirm={handleConfirm}
        />
      ) : (
        <InputBar
          value={inputValue}
          onChange={setInputValue}
          onSubmit={handleSubmit}
          isLoading={isLoading}
        />
      )}
      <InfoBar model={model} provider={provider} />
    </Box>
  );
}
