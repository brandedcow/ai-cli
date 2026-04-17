import React, { useState, useCallback, useRef } from "react";
import { Box, Static, useApp } from "ink";
import { InfoBar } from "./InfoBar.js";
import { Message, StreamingMessage, type ChatMessage } from "./Message.js";
import { InputBar } from "./InputBar.js";
import { streamResponse } from "../chat.js";

interface AppProps {
  model: string;
  provider: string;
  system: string;
}

export function App({ model, provider, system }: AppProps) {
  const { exit } = useApp();
  const [completedMessages, setCompletedMessages] = useState<ChatMessage[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  // Keep a ref in sync so the async callback always sees current messages
  const messagesRef = useRef<ChatMessage[]>([]);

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

      const userMsg: ChatMessage = { role: "user", content: trimmed };
      const newMessages = [...messagesRef.current, userMsg];
      messagesRef.current = newMessages;
      setCompletedMessages(newMessages);

      const apiMessages = newMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const reply = await streamResponse(
        apiMessages,
        model,
        system,
        provider,
        (token) => setStreamingContent((prev) => prev + token),
      );

      const assistantMsg: ChatMessage = { role: "assistant", content: reply };
      const withReply = [...newMessages, assistantMsg];
      messagesRef.current = withReply;
      setCompletedMessages(withReply);
      setStreamingContent("");
      setIsLoading(false);
    },
    [model, system, provider, exit],
  );

  return (
    <Box flexDirection="column">
      <Static items={completedMessages}>
        {(msg, i) => <Message key={i} message={msg} />}
      </Static>
      {isLoading && <StreamingMessage content={streamingContent} />}
      <InputBar
        value={inputValue}
        onChange={setInputValue}
        onSubmit={handleSubmit}
        isLoading={isLoading}
      />
      <InfoBar model={model} provider={provider} />
    </Box>
  );
}
