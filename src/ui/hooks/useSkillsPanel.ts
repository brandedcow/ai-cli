import { useState, useCallback, useMemo } from "react";
import type { SkillEntry } from "./useSkillLifecycle.js";

export interface SkillsPanelState {
  isOpen: boolean;
  open: (skills: SkillEntry[]) => void;
  close: () => void;
  skills: SkillEntry[];
  selectedIndex: number;
  moveUp: () => void;
  moveDown: (count: number) => void;
  getSelectedSkill: () => SkillEntry | null;
}

export function useSkillsPanel(): SkillsPanelState {
  const [isOpen, setIsOpen] = useState(false);
  const [skills, setSkills] = useState<SkillEntry[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const open = useCallback((fresh: SkillEntry[]) => {
    setSkills(fresh);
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

  const getSelectedSkill = useCallback((): SkillEntry | null => {
    return skills[selectedIndex] ?? null;
  }, [skills, selectedIndex]);

  return useMemo(() => ({
    isOpen,
    open,
    close,
    skills,
    selectedIndex,
    moveUp,
    moveDown,
    getSelectedSkill,
  }), [isOpen, open, close, skills, selectedIndex, moveUp, moveDown, getSelectedSkill]);
}
