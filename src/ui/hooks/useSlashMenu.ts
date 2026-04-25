import { useState, useMemo, useCallback } from "react";
import { ALL_COMMANDS, type SlashCommand } from "../../core/commands.js";

export interface SlashMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredCommands: SlashCommand[];
  handleInputChange: (value: string, setInputValue: (v: string) => void) => void;
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: (val?: string) => void;
  getSelectedCommand: () => SlashCommand | null;
}

export function useSlashMenu(inputValue: string, extraCommands: SlashCommand[] = []): SlashMenuState {
  const [_isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const filteredCommands = useMemo(() => {
    if (!inputValue.startsWith("/")) return [];
    const query = inputValue.slice(1).toLowerCase();
    // Built-ins take precedence; extras fill in non-colliding names
    const builtInNames = new Set(ALL_COMMANDS.map((c) => c.name));
    const merged = [
      ...ALL_COMMANDS,
      ...extraCommands.filter((c) => !builtInNames.has(c.name)),
    ];
    if (!query) return merged;
    return merged.filter((c) => c.name.startsWith(query));
  }, [inputValue, extraCommands]);

  const isOpen = _isOpen && filteredCommands.length > 0 && (dismissedAt === null || (inputValue !== dismissedAt && inputValue.length > dismissedAt.length));

  const handleInputChange = useCallback(
    (value: string, setInputValue: (v: string) => void) => {
      setInputValue(value);
      if (value.startsWith("/") && !value.includes(" ")) {
        setIsOpen(true);
        setSelectedIndex(0);
        setDismissedAt(null);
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
    setSelectedIndex((i) => Math.min(Math.max(0, count - 1), i + 1));
  }, []);

  const close = useCallback((val?: string) => {
    setIsOpen(false);
    setSelectedIndex(0);
    setDismissedAt(val ?? inputValue);
  }, [inputValue]);

  const getSelectedCommand = useCallback((): SlashCommand | null => {
    if (filteredCommands.length === 0) return null;
    const clampedIndex = Math.max(0, Math.min(selectedIndex, filteredCommands.length - 1));
    return filteredCommands[clampedIndex] ?? null;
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
