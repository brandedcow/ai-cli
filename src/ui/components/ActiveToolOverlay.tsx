import React from "react";
import type { ToolConfirmAction } from "../../core/chat.js";
import { InputBar } from "./InputBar.js";
import { ConfirmBar } from "./ConfirmBar.js";
import { FileWriteConfirmBar } from "./FileWriteConfirmBar.js";

interface ActiveToolOverlayProps {
  pendingConfirm: { name: string; input: Record<string, unknown> } | null;
  onConfirm: (result: ToolConfirmAction) => void;
  inputValue: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  isLoading: boolean;
  inputResetKey?: number;
}

export function ActiveToolOverlay({
  pendingConfirm,
  onConfirm,
  inputValue,
  onChange,
  onSubmit,
  isLoading,
  inputResetKey,
}: ActiveToolOverlayProps) {
  if (
    pendingConfirm &&
    pendingConfirm.name === "file_manager" &&
    (pendingConfirm.input.operation as string) === "write"
  ) {
    return (
      <FileWriteConfirmBar
        path={pendingConfirm.input.path as string}
        content={(pendingConfirm.input.content as string) ?? ""}
        onConfirm={onConfirm}
      />
    );
  }

  if (pendingConfirm) {
    return (
      <ConfirmBar
        name={pendingConfirm.name}
        input={pendingConfirm.input}
        onConfirm={onConfirm}
      />
    );
  }

  return (
    <InputBar
      value={inputValue}
      onChange={onChange}
      onSubmit={onSubmit}
      isLoading={isLoading}
      resetKey={inputResetKey}
    />
  );
}
