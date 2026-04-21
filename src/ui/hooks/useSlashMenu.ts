import { useState, useMemo, useCallback } from "react";
import { filterCommands, type SlashCommand } from "../slashCommands.js";

export interface SlashMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredCommands: SlashCommand[];
  handleInputChange: (value: string, setInputValue: (v: string) => void) => void;
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: () => void;
  getSelectedCommand: () => SlashCommand | null;
}

export function useSlashMenu(inputValue: string): SlashMenuState {
  const [_isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const filteredCommands = useMemo(() => {
    if (!inputValue.startsWith("/")) return [];
    const query = inputValue.slice(1);
    return filterCommands(query);
  }, [inputValue]);

  const isOpen = _isOpen && filteredCommands.length > 0;

  const handleInputChange = useCallback(
    (value: string, setInputValue: (v: string) => void) => {
      setInputValue(value);
      if (value.startsWith("/") && !value.includes(" ")) {
        setIsOpen(true);
        setSelectedIndex(0);
      } else {
        setIsOpen(false);
      }
    },
    [],
  );

  const moveUp = useCallback(() => {
    setSelectedIndex((i) => Math.max(0, i - 1));
  }, []);

  const moveDown = useCallback((count: number) => {
    setSelectedIndex((i) => Math.min(count - 1, i + 1));
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setSelectedIndex(0);
  }, []);

  const getSelectedCommand = useCallback((): SlashCommand | null => {
    return filteredCommands[selectedIndex] ?? null;
  }, [filteredCommands, selectedIndex]);

  return {
    isOpen,
    selectedIndex,
    filteredCommands,
    handleInputChange,
    moveUp,
    moveDown,
    close,
    getSelectedCommand,
  };
}
