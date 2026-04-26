import { useState, useCallback, useMemo } from "react";
import { listSkillsWithSource } from "../../core/skills.js";

export interface SkillEntry {
  name: string;
  description?: string;
  source: "global" | "local";
}

export interface SkillLifecycle {
  availableSkills: SkillEntry[];
  skillCommands: { name: string; description: string }[];
  refreshSkills: () => void;
}

function loadSkillEntries(): SkillEntry[] {
  return listSkillsWithSource().map((s) => ({
    name: s.name,
    description: s.description,
    source: s.source,
  }));
}

export function useSkillLifecycle(): SkillLifecycle {
  const [skillItems, setSkillItems] = useState<SkillEntry[]>(loadSkillEntries);

  const refreshSkills = useCallback(() => {
    setSkillItems(loadSkillEntries());
  }, []);

  const skillCommands = useMemo(
    () => skillItems.map((s) => ({ name: s.name, description: s.description ?? "skill" })),
    [skillItems]
  );

  return useMemo(() => ({
    availableSkills: skillItems,
    skillCommands,
    refreshSkills,
  }), [skillItems, skillCommands, refreshSkills]);
}
