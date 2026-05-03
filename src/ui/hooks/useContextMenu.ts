import { useState, useCallback, useMemo } from "react";
import type { ContextManager } from "../../core/context.js";
import type { ChatManager } from "./useChatManager.js";

export interface ContextMenuState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  selectedIndex: number;
  totalItems: number;
  moveUp: () => void;
  moveDown: (count: number) => void;
  
  // Trim feature state
  trimInputActive: boolean;
  trimInputValue: string;
  toggleTrim: () => void;
  handleTrimInput: (char: string, key: { backspace?: boolean; delete?: boolean }) => void;
  executeTrim: (contextManager: ContextManager, chat: ChatManager) => void;
}

export function useContextMenu(): ContextMenuState {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [trimInputActive, setTrimInputActive] = useState(false);
  const [trimInputValue, setTrimInputValue] = useState("");

  const totalItems = 4; // 3 toggles + 1 trim action

  const open = useCallback(() => {
    setSelectedIndex(0);
    setIsOpen(true);
    setTrimInputActive(false);
    setTrimInputValue("");
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setSelectedIndex(0);
    setTrimInputActive(false);
    setTrimInputValue("");
  }, []);

  const moveUp = useCallback(() => {
    if (trimInputActive) return;
    setSelectedIndex((i) => Math.max(0, i - 1));
  }, [trimInputActive]);

  const moveDown = useCallback((count: number) => {
    if (trimInputActive) return;
    setSelectedIndex((i) => Math.min(count - 1, i + 1));
  }, [trimInputActive]);

  const toggleTrim = useCallback(() => {
    setTrimInputActive((v) => !v);
    setTrimInputValue("");
  }, []);

  const handleTrimInput = useCallback((char: string, key: { backspace?: boolean; delete?: boolean }) => {
    if (key.backspace || key.delete) {
      setTrimInputValue((prev) => prev.slice(0, -1));
      return;
    }
    if (/^\d$/.test(char)) {
      setTrimInputValue((prev) => prev + char);
    }
  }, []);

  const executeTrim = useCallback((contextManager: ContextManager, chat: ChatManager) => {
    const n = parseInt(trimInputValue, 10);
    if (!isNaN(n)) {
      const trimmed = contextManager.trimHistory(chat.llmMessages, n);
      chat.overwriteHistory(trimmed);
      chat.pushEvent({ type: "context_trim", keepLast: n });
    }
    setTrimInputActive(false);
    setTrimInputValue("");
  }, [trimInputValue]);

  return useMemo(() => ({
    isOpen,
    open,
    close,
    selectedIndex,
    totalItems,
    moveUp,
    moveDown,
    trimInputActive,
    trimInputValue,
    toggleTrim,
    handleTrimInput,
    executeTrim,
  }), [isOpen, open, close, selectedIndex, totalItems, moveUp, moveDown, trimInputActive, trimInputValue, toggleTrim, handleTrimInput, executeTrim]);
}
