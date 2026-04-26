import React from "react";
import { Box, Text } from "ink";
import type { SkillEntry } from "../hooks/useSkillLifecycle.js";

interface SkillsPanelProps {
  skills: SkillEntry[];
  selectedIndex: number;
}

export function SkillsPanel({ skills, selectedIndex }: SkillsPanelProps) {
  const nameWidth = skills.reduce((max, s) => Math.max(max, s.name.length), 6);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1}>
      {skills.length === 0 ? (
        <Box flexDirection="column">
          <Text dimColor>No skills found.</Text>
          <Text dimColor>Add a SKILL.md to ~/.ai-cli/skills/{"<name>"}/SKILL.md</Text>
        </Box>
      ) : (
        skills.map((s, i) => {
          const isSelected = i === selectedIndex;
          return (
            <Box key={s.name}>
              <Text color="cyan">{isSelected ? "› " : "  "}</Text>
              <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>
                {s.name.padEnd(nameWidth + 2)}
              </Text>
              <Text color="gray">{(s.description ?? "").padEnd(42)}</Text>
              <Text color={s.source === "local" ? "cyan" : "gray"} dimColor={s.source === "global"}>
                {s.source}
              </Text>
            </Box>
          );
        })
      )}
      <Box marginTop={1}>
        <Text dimColor>↑↓ navigate  enter select  esc close</Text>
      </Box>
    </Box>
  );
}
