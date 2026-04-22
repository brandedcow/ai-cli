import type { ToolConfirmAction } from "../../core/chat.js";
import { InputBar } from "./InputBar.js";
import { ConfirmBar } from "./ConfirmBar.js";
import { FileWriteConfirmBar } from "./FileWriteConfirmBar.js";

interface ActionBarProps {
  pendingConfirm: { name: string; input: Record<string, unknown> } | null;
  onConfirm: (result: ToolConfirmAction) => void;
  inputValue: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  isLoading: boolean;
  suppressTextInput?: boolean;
}

export function ActionBar({
  pendingConfirm,
  onConfirm,
  inputValue,
  onChange,
  onSubmit,
  isLoading,
  suppressTextInput,
}: ActionBarProps) {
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
      suppressTextInput={suppressTextInput}
    />
  );
}
