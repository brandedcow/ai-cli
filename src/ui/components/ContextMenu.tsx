import React from "react";
import { Box, Text } from "ink";
import type { ContextUsage, SegmentKey } from "../../core/context.js";

const BAR_WIDTH = 10;

function formatBar(pct: number, width: number): string {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function formatTokens(tokens: number): string {
  if (tokens >= 10_000) return `~${Math.round(tokens / 1000)}k tok`;
  if (tokens >= 1_000) return `~${(Math.round(tokens / 100) / 10).toFixed(1)}k tok`;
  return `~${tokens} tok`;
}

function formatLimit(n: number): string {
  return n >= 1_000 ? `${Math.round(n / 1000)}k` : String(n);
}

interface ContextMenuProps {
  usage: ContextUsage;
  selectedIndex: number;
  trimInputActive: boolean;
  trimInputValue: string;
}

const SEGMENT_KEYS: SegmentKey[] = ["claudeMd", "persona", "tools", "repoMap"];
const ROW_COUNT = 5; // 4 toggles + 1 trim action
export { ROW_COUNT as CONTEXT_MENU_ROW_COUNT };

export function ContextMenu({
  usage,
  selectedIndex,
  trimInputActive,
  trimInputValue,
}: ContextMenuProps) {
  const totalBarColor =
    usage.totalPct > 80 ? "red" : usage.totalPct > 60 ? "yellow" : "green";

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1}>
      {/* Header: total usage bar */}
      <Box marginBottom={1}>
        <Text color="gray">[</Text>
        <Text color={totalBarColor}>{formatBar(usage.totalPct, 20)}</Text>
        <Text color="gray">]</Text>
        <Text color="white"> {usage.totalPct.toFixed(1)}%</Text>
        <Text dimColor> of {formatLimit(usage.contextWindow).padStart(6)} tokens</Text>
      </Box>

      {/* Segment rows: claudeMd, persona, tools */}
      {usage.segments.map((seg, i) => {
        const isSelected = selectedIndex === i;
        const segKey = SEGMENT_KEYS[i];
        const bar = formatBar(seg.pct, BAR_WIDTH);
        const barColor = seg.enabled ? "green" : "gray";
        const nameColor = isSelected ? "cyan" : seg.enabled ? "white" : "gray";
        const cursor = isSelected ? ">" : " ";

        return (
          <Box key={seg.key}>
            <Text color="cyan">{cursor} </Text>
            <Text color={nameColor} bold={isSelected}>
              {seg.name.padEnd(9)}
            </Text>
            <Text color={barColor}>{bar}</Text>
            <Text dimColor>{"  "}</Text>
            <Text color="white">{seg.pct.toFixed(1).padStart(5)}%</Text>
            <Text dimColor>{"  "}</Text>
            <Text dimColor>{formatTokens(seg.tokens).padEnd(12)}</Text>
            <Text color={seg.enabled ? "green" : "gray"}>
              [{seg.enabled ? "ON " : "OFF"}]
            </Text>
            {segKey && <Text dimColor>  space to toggle</Text>}
          </Box>
        );
      })}

      {/* History row (info only, no toggle) */}
      <Box>
        <Text color="gray">{"  "}</Text>
        <Text dimColor>{"history  "}</Text>
        <Text color="yellow">{formatBar(usage.history.pct, BAR_WIDTH)}</Text>
        <Text dimColor>{"  "}</Text>
        <Text color="white">{usage.history.pct.toFixed(1).padStart(5)}%</Text>
        <Text dimColor>{"  "}</Text>
        <Text dimColor>{formatTokens(usage.history.tokens).padEnd(12)}</Text>
        <Text dimColor>[{usage.history.tokens.toString().padStart(6)} tok]</Text>
      </Box>

      <Box marginTop={1}>
        {selectedIndex === 4 && trimInputActive ? (
          <Box>
            <Text color="cyan">{"> "}</Text>
            <Text color="white">trim history to last </Text>
            <Text color="cyan">{trimInputValue || "_"}</Text>
            <Text color="white"> messages  </Text>
            <Text dimColor>(enter to confirm, esc to cancel)</Text>
          </Box>
        ) : (
          <Box>
            <Text color={selectedIndex === 4 ? "cyan" : "gray"}>
              {selectedIndex === 4 ? "> " : "  "}
            </Text>
            <Text color={selectedIndex === 4 ? "white" : "gray"}>
              trim history to last N messages
            </Text>
            {selectedIndex === 4 && (
              <Text dimColor>  (enter to activate)</Text>
            )}
          </Box>
        )}
      </Box>

      <Box marginTop={1}>
        <Text dimColor>↑↓ navigate  space toggle  enter trim  esc close</Text>
      </Box>
    </Box>
  );
}
