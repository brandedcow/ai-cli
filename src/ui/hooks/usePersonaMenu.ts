import { useState, useMemo, useCallback } from "react";

export interface PersonaMenuItem {
  name: string;
  description?: string;
}

export interface PersonaMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredItems: PersonaMenuItem[];
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: (val?: string) => void;
  getSelectedName: () => string | null;
}

/** Match "/persona <subcommand> <partial>" — fires only after a name-bearing subcommand + space */
function parsePersonaArg(inputValue: string): string | null {
  const m = inputValue.match(/^\/persona\s+(use|edit|remove)\s(.*)$/i);
  return m ? m[2] : null;
}

/**
 * Menu state for `/persona <tab-complete>`.
 * Opens when inputValue matches "/persona <partial>".
 * Escape dismisses for the current input value; typing a new char reopens.
 */
export function usePersonaMenu(
  inputValue: string,
  allItems: PersonaMenuItem[]
): PersonaMenuState {
  const [selectedIndex, setSelectedIndex] = useState(0);
  /** The inputValue at which the user last pressed Escape — keep closed for that exact value. */
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const partialArg = useMemo(() => parsePersonaArg(inputValue), [inputValue]);

  const filteredItems = useMemo(() => {
    if (partialArg === null) return [];
    if (!partialArg) return allItems;
    const q = partialArg.toLowerCase();
    return allItems.filter((item) => item.name.toLowerCase().startsWith(q));
  }, [partialArg, allItems]);

  const isOpen =
    partialArg !== null &&
    filteredItems.length > 0 &&
    (dismissedAt === null || (inputValue !== dismissedAt && inputValue.length > dismissedAt.length));

  const moveUp = useCallback(() => {
    setSelectedIndex((i) => Math.max(0, i - 1));
  }, []);

  const moveDown = useCallback((count: number) => {
    setSelectedIndex((i) => Math.min(count - 1, i + 1));
  }, []);

  const close = useCallback((val?: string) => {
    setDismissedAt(val ?? inputValue);
  }, [inputValue]);

  const getSelectedName = useCallback((): string | null => {
    const clamped = Math.min(selectedIndex, filteredItems.length - 1);
    return filteredItems[clamped]?.name ?? null;
  }, [filteredItems, selectedIndex]);

  return {
    isOpen,
    selectedIndex,
    filteredItems,
    moveUp,
    moveDown,
    close,
    getSelectedName,
  };
}
