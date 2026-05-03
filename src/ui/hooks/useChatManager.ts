import { useState, useCallback, useRef, useMemo } from "react";
import { streamResponse } from "../../core/chat.js";
import type { AppEvent, AppEventWithoutId } from "../../types/events.js";
import type { ProviderMessage } from "../../providers/types.js";
import type { ToolStatus } from "../../tools/index.js";
import type { ContextManager } from "../../core/context.js";
import type { ToolConfirmAction } from "../../providers/types.js";

export interface ChatManager {
  events: AppEvent[];
  streamingContent: string;
  streamingThought: string;
  isLoading: boolean;
  committedCount: number;
  llmMessages: ProviderMessage[];
  startTurn: (
    userInput: string,
    expandedInput: string,
    model: string,
    provider: string,
    contextManager: ContextManager,
    onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
  ) => Promise<void>;
  cancelTurn: () => string;
  pushEvent: (event: AppEventWithoutId) => void;
  clearHistory: (contextManager: ContextManager) => void;
  onAssistantTurn: (thought: string, text: string) => void;
  onToolCall: (name: string, input: Record<string, unknown>, result: string, status: ToolStatus) => void;
  overwriteHistory: (messages: ProviderMessage[]) => void;
}

export function useChatManager(): ChatManager {
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [llmMessages, setLlmMessages] = useState<ProviderMessage[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const eventIdRef = useRef(0);
  const nextId = () => `ev-${++eventIdRef.current}`;

  const abortControllerRef = useRef<AbortController | null>(null);

  // Snapshots for cancellation
  const eventsSnapshotRef = useRef<number>(0);
  const llmSnapshotRef = useRef<ProviderMessage[]>([]);
  const inputSnapshotRef = useRef<string>("");

  const pushEvent = useCallback((event: AppEventWithoutId) => {
    setEvents((prev) => [...prev, { ...event, id: nextId() } as AppEvent]);
  }, []);

  const onAssistantTurn = useCallback((thought: string, text: string) => {
    setStreamingContent("");
    setStreamingThought("");
    setEvents((prev) => {
      const next = [...prev];
      if (thought) next.push({ type: "thinking", text: thought, id: nextId() });
      if (text) next.push({ type: "assistant", text, id: nextId() });
      return next;
    });
  }, []);

  const onToolCall = useCallback(
    (name: string, input: Record<string, unknown>, result: string, status: ToolStatus) => {
      setEvents((prev) => [...prev, { type: "tool_call", name, input, result, status, id: nextId() }]);
    },
    []
  );

  const overwriteHistory = useCallback((messages: ProviderMessage[]) => {
    setLlmMessages(messages);
  }, []);

  const clearHistory = useCallback((_contextManager: ContextManager) => {
    setLlmMessages([]);
    setEvents([{ type: "assistant", text: "Conversation history cleared.", id: nextId() }]);
  }, []);

  const cancelTurn = useCallback(() => {
    abortControllerRef.current?.abort();
    setEvents((prev) => prev.slice(0, eventsSnapshotRef.current));
    setLlmMessages(llmSnapshotRef.current);
    const restoredInput = inputSnapshotRef.current;
    
    setStreamingContent("");
    setStreamingThought("");
    setIsLoading(false);
    
    return restoredInput;
  }, []);

  const startTurn = useCallback(
    async (
      userInput: string,
      expandedInput: string,
      model: string,
      provider: string,
      contextManager: ContextManager,
      onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
    ) => {
      // Take snapshots
      eventsSnapshotRef.current = events.length;
      llmSnapshotRef.current = [...llmMessages];
      inputSnapshotRef.current = userInput;

      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      setIsLoading(true);
      setStreamingContent("");
      setStreamingThought("");

      const userMsgEvent: AppEvent = { type: "user", text: userInput, id: nextId() };
      const userLlmMsg: ProviderMessage = { role: "user", content: expandedInput };

      setEvents((prev) => [...prev, userMsgEvent]);
      const initialMsgs = [...llmMessages, userLlmMsg];
      setLlmMessages(initialMsgs);

      try {
        const { text: reply, thought, messages: updatedMessages } = await streamResponse(
          initialMsgs,
          model,
          contextManager.buildSystemPrompt(),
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
          signal
        );

        if (signal.aborted) return;

        setLlmMessages(updatedMessages);
        if (reply) {
          setEvents((prev) => {
            const next = [...prev];
            if (thought) next.push({ type: "thinking", text: thought, id: nextId() });
            next.push({ type: "assistant", text: reply, id: nextId() });
            return next;
          });
        }
      } catch (err) {
        if (signal.aborted) return;
        setEvents((prev) => [
          ...prev,
          { type: "assistant", text: `Error: ${err instanceof Error ? err.message : String(err)}`, id: nextId() },
        ]);
      } finally {
        if (!signal.aborted) {
          setStreamingContent("");
          setStreamingThought("");
          setIsLoading(false);
        }
      }
    },
    [events.length, llmMessages, onAssistantTurn, onToolCall]
  );

  return useMemo(() => ({
    events,
    streamingContent,
    streamingThought,
    isLoading,
    committedCount: isLoading ? eventsSnapshotRef.current : events.length,
    llmMessages,
    startTurn,
    cancelTurn,
    pushEvent,
    clearHistory,
    onAssistantTurn,
    onToolCall,
    overwriteHistory,
  }), [events, streamingContent, streamingThought, isLoading, llmMessages, startTurn, cancelTurn, pushEvent, clearHistory, onAssistantTurn, onToolCall, overwriteHistory]);
}
