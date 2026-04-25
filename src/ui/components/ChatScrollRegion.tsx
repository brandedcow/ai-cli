import React from "react";
import { Box, Static } from "ink";
import { EventRenderer } from "./EventRenderer.js";
import { StreamingMessage } from "./Message.js";
import type { AppEvent } from "../../types/events.js";

interface ChatScrollRegionProps {
  events: AppEvent[];
  committedCount: number;
  streamingContent: string;
  streamingThought: string;
  isLoading: boolean;
}

export function ChatScrollRegion({
  events,
  committedCount,
  streamingContent,
  streamingThought,
  isLoading,
}: ChatScrollRegionProps) {
  const history = events.slice(0, committedCount);
  const live = events.slice(committedCount);

  return (
    <Box flexDirection="column">
      <Static items={history}>
        {(event) => <EventRenderer key={event.id} event={event} />}
      </Static>
      {live.map((event) => (
        <EventRenderer key={event.id} event={event} />
      ))}
      {isLoading && (
        <StreamingMessage content={streamingContent} thought={streamingThought} />
      )}
    </Box>
  );
}
