import { useState, useCallback, useRef, useMemo } from "react";
import { streamResponse } from "../../core/chat.js";
import type { AppEvent } from "../../types/events.js";
import type { ProviderMessage } from "../../providers/types.js";
import type { ToolStatus } from "../../tools/index.js";
import type { ContextManager } from "../../core/context.js";
import type { ToolConfirmAction } from "../../providers/types.js";

export interface ChatManager {
  events: AppEvent[];
  streamingContent: string;
  streamingThought: string;
  isLoading: boolean;
  llmMessages: ProviderMessage[];
  startTurn: (
    userInput: string,
    expandedInput: string,
    model: string,
    provider: string,
    contextManager: ContextManager,
    onToolConfirm: (name: string, input: Record<string, unknown>) => Promise<ToolConfirmAction>
  ) => Promise<void>;
  cancelTurn: () => string; // Returns the input to restore
  pushEvent: (event: AppEvent) => void;
  clearHistory: (contextManager: ContextManager) => void;
  onAssistantTurn: (thought: string, text: string) => void;
  onToolCall: (name: string, input: Record<string, unknown>, result: string, status: ToolStatus) => void;
}

export function useChatManager(): ChatManager {
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingThought, setStreamingThought] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const llmMessagesRef = useRef<ProviderMessage[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Snapshots for cancellation
  const eventsSnapshotRef = useRef<number>(0);
  const llmSnapshotRef = useRef<ProviderMessage[]>([]);
  const inputSnapshotRef = useRef<string>("");

  const pushEvent = useCallback((event: AppEvent) => {
    setEvents((prev) => [...prev, event]);
  }, []);

  const onAssistantTurn = useCallback((thought: string, text: string) => {
    setStreamingContent("");
    setStreamingThought("");
    if (thought) setEvents((prev) => [...prev, { type: "thinking", text: thought }]);
    if (text) setEvents((prev) => [...prev, { type: "assistant", text }]);
  }, []);

  const onToolCall = useCallback(
    (name: string, input: Record<string, unknown>, result: string, status: ToolStatus) => {
      setEvents((prev) => [...prev, { type: "tool_call", name, input, result, status }]);
    },
    []
  );

  const clearHistory = useCallback((contextManager: ContextManager) => {
    llmMessagesRef.current = [];
    setEvents([{ type: "assistant", text: "Conversation history cleared." }]);
  }, []);

  const cancelTurn = useCallback(() => {
    abortControllerRef.current?.abort();
    setEvents((prev) => prev.slice(0, eventsSnapshotRef.current));
    llmMessagesRef.current = llmSnapshotRef.current;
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
      setEvents((prev) => {
        eventsSnapshotRef.current = prev.length;
        return prev;
      });
      llmSnapshotRef.current = [...llmMessagesRef.current];
      inputSnapshotRef.current = userInput;

      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      setIsLoading(true);
      setStreamingContent("");
      setStreamingThought("");

      setEvents((prev) => [...prev, { type: "user", text: userInput }]);
      llmMessagesRef.current = [...llmMessagesRef.current, { role: "user", content: expandedInput }];

      try {
        const { text: reply, thought, messages: updatedMessages } = await streamResponse(
          llmMessagesRef.current,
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

        llmMessagesRef.current = updatedMessages;
        if (reply) {
          if (thought) setEvents((prev) => [...prev, { type: "thinking", text: thought }]);
          setEvents((prev) => [...prev, { type: "assistant", text: reply }]);
        }
      } catch (err) {
        if (signal.aborted) return;
        setEvents((prev) => [
          ...prev,
          { type: "assistant", text: `Error: ${err instanceof Error ? err.message : String(err)}` },
        ]);
      } finally {
        if (!signal.aborted) {
          setStreamingContent("");
          setStreamingThought("");
          setIsLoading(false);
        }
      }
    },
    [onAssistantTurn, onToolCall]
  );

  return useMemo(() => ({
    events,
    streamingContent,
    streamingThought,
    isLoading,
    llmMessages: llmMessagesRef.current,
    startTurn,
    cancelTurn,
    pushEvent,
    clearHistory,
    onAssistantTurn,
    onToolCall,
  }), [events, streamingContent, streamingThought, isLoading, startTurn, cancelTurn, pushEvent, clearHistory, onAssistantTurn, onToolCall]);
}
