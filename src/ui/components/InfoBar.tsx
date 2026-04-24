import React from "react";
import { Box, Text } from "ink";
import type { ContextUsage } from "../../core/context.js";

const BAR_WIDTH = 20;

function formatLimit(n: number): string {
  return n >= 1_000 ? `${Math.round(n / 1000)}k` : String(n);
}

function formatBar(pct: number): string {
  const filled = Math.max(0, Math.min(BAR_WIDTH, Math.round((pct / 100) * BAR_WIDTH)));
  return "█".repeat(filled) + "░".repeat(BAR_WIDTH - filled);
}

interface InfoBarProps {
  model: string;
  persona?: string;
  usage: ContextUsage;
}

export function InfoBar({ model, persona, usage }: InfoBarProps) {
  const bar = formatBar(usage.totalPct);
  const barColor =
    usage.totalPct > 80 ? "red" : usage.totalPct > 60 ? "yellow" : "green";

  return (
    <Box borderStyle="single" borderColor="gray" paddingX={1} flexDirection="row">
      {/* Left: usage bar */}
      <Box>
        <Text color="gray">[</Text>
        <Text color={barColor}>{bar}</Text>
        <Text color="gray">]</Text>
        <Text color="white"> {usage.totalPct.toFixed(1)}%</Text>
        <Text dimColor> of {formatLimit(usage.contextWindow)}</Text>
      </Box>

      {/* Spacer fills the gap */}
      <Box flexGrow={1} />

      {/* Right: model + optional persona */}
      <Text color="white">{model}</Text>
      {persona && (
        <>
          <Text color="gray"> │ </Text>
          <Text color="magenta">{persona}</Text>
        </>
      )}
    </Box>
  );
}

interface InterviewModeBarProps {
  name: string;
}

export function InterviewModeBar({ name }: InterviewModeBarProps) {
  return (
    <Box borderStyle="single" borderColor="magenta" paddingX={1}>
      <Text bold color="magenta">persona interview</Text>
      <Text color="gray"> │ </Text>
      <Text color="white">{name}</Text>
      <Text color="gray"> │ </Text>
      <Text dimColor>/cancel to abort</Text>
    </Box>
  );
}
