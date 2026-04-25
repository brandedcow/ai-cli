import { useState, useMemo, useCallback } from "react";

export interface SkillMenuItem {
  name: string;
  description?: string;
}

export interface SkillMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredItems: SkillMenuItem[];
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: (val?: string) => void;
  getSelectedName: () => string | null;
}

/** Match "/skill <subcommand> <partial>" — fires only for edit and remove (not add). */
function parseSkillArg(inputValue: string): string | null {
  const m = inputValue.match(/^\/skill\s+(edit|remove)\s(.*)$/i);
  return m ? m[2] : null;
}

/**
 * Menu state for `/skill edit|remove <tab-complete>`.
 * Opens when inputValue matches "/skill edit|remove <partial>".
 * Escape dismisses for the current input value; typing a new char reopens.
 */
export function useSkillMenu(
  inputValue: string,
  allItems: SkillMenuItem[]
): SkillMenuState {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const partialArg = useMemo(() => parseSkillArg(inputValue), [inputValue]);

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
