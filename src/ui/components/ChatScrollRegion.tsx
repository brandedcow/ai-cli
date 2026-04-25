import React from "react";
import { Box, Static } from "ink";
import { EventRenderer } from "./EventRenderer.js";
import { StreamingMessage } from "./Message.js";
import type { AppEvent } from "../../types/events.js";

interface ChatScrollRegionProps {
  events: AppEvent[];
  streamingContent: string;
  streamingThought: string;
  isLoading: boolean;
}

export function ChatScrollRegion({
  events,
  streamingContent,
  streamingThought,
  isLoading,
}: ChatScrollRegionProps) {
  return (
    <Box flexDirection="column">
      <Static items={events}>
        {(event) => <EventRenderer key={event.id} event={event} />}
      </Static>
      {isLoading && (
        <StreamingMessage content={streamingContent} thought={streamingThought} />
      )}
    </Box>
  );
}
