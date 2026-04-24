import { useState, useCallback } from "react";

export interface ContextMenuState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  selectedIndex: number;
  moveUp: () => void;
  moveDown: (count: number) => void;
}

export function useContextMenu(): ContextMenuState {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const open = useCallback(() => {
    setSelectedIndex(0);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setSelectedIndex(0);
  }, []);

  const moveUp = useCallback(() => {
    setSelectedIndex((i) => Math.max(0, i - 1));
  }, []);

  const moveDown = useCallback((count: number) => {
    setSelectedIndex((i) => Math.min(count - 1, i + 1));
  }, []);

  return { isOpen, open, close, selectedIndex, moveUp, moveDown };
}
