import { useState, useMemo, useCallback } from "react";

export interface PersonaSubMenuItem {
  name: string;
  description?: string;
}

export interface PersonaSubMenuState {
  isOpen: boolean;
  selectedIndex: number;
  filteredItems: PersonaSubMenuItem[];
  moveUp: () => void;
  moveDown: (count: number) => void;
  close: (val?: string) => void;
  getSelectedName: () => string | null;
}

export const PERSONA_SUBCOMMANDS: PersonaSubMenuItem[] = [
  { name: "add", description: "Create new persona" },
  { name: "use", description: "Switch active persona" },
  { name: "edit", description: "Display persona file" },
  { name: "remove", description: "Delete a persona" },
];

/** Match "/persona <partial>" where there is no second space yet */
function parseSubArg(inputValue: string): string | null {
  const m = inputValue.match(/^\/persona\s([^\s]*)$/i);
  return m ? m[1] : null;
}

/**
 * Menu state for `/persona <tab-complete-subcommand>`.
 * Opens when inputValue is "/persona " through "/persona <word>" (no second space).
 */
export function usePersonaSubcommandMenu(inputValue: string): PersonaSubMenuState {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const partialArg = useMemo(() => parseSubArg(inputValue), [inputValue]);

  const filteredItems = useMemo(() => {
    if (partialArg === null) return [];
    if (!partialArg) return PERSONA_SUBCOMMANDS;
    const q = partialArg.toLowerCase();
    return PERSONA_SUBCOMMANDS.filter((item) => item.name.toLowerCase().startsWith(q));
  }, [partialArg]);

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
