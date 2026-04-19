import { useState, useRef } from "react";
import type { Key } from "ink";
import type { ToolConfirmAction } from "../../chat.js";

export type PickerAction = "allow" | "discuss" | "decline";

export interface PickerOption {
  label: string;
  action: PickerAction;
  color: string;
  hint: string;
}

export const PICKER_OPTIONS: PickerOption[] = [
  { label: "Allow",   action: "allow",   color: "green", hint: "Note" },
  { label: "Discuss", action: "discuss", color: "blue",  hint: "Message" },
  { label: "Decline", action: "decline", color: "red",   hint: "Note" },
];

export interface UsePickerReturn {
  selectedIndex: number;
  text: string;
  selected: PickerOption;
  /** Call from your own useInput handler; returns true if the event was consumed. */
  handleInput: (char: string, key: Key) => boolean;
}

export function usePicker(onConfirm: (result: ToolConfirmAction) => void): UsePickerReturn {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [text, setText] = useState("");

  // Refs mirror state so handleInput always reads current values (no stale closures).
  const selectedIndexRef = useRef(selectedIndex);
  const textRef = useRef(text);

  selectedIndexRef.current = selectedIndex;
  textRef.current = text;

  function handleInput(char: string, key: Key): boolean {
    const currentIndex = selectedIndexRef.current;
    const currentText = textRef.current;

    if (key.upArrow) {
      const next = (currentIndex - 1 + PICKER_OPTIONS.length) % PICKER_OPTIONS.length;
      selectedIndexRef.current = next;
      setSelectedIndex(next);
      return true;
    } else if (key.downArrow) {
      const next = (currentIndex + 1) % PICKER_OPTIONS.length;
      selectedIndexRef.current = next;
      setSelectedIndex(next);
      return true;
    } else if (key.return) {
      onConfirm(currentText.trim() ? { action: PICKER_OPTIONS[currentIndex].action, text: currentText.trim() } : { action: PICKER_OPTIONS[currentIndex].action });
      return true;
    } else if (key.escape) {
      if (currentText.length > 0) {
        textRef.current = "";
        setText("");
      } else {
        onConfirm({ action: "decline" });
      }
      return true;
    } else if (key.backspace || key.delete) {
      const next = currentText.slice(0, -1);
      textRef.current = next;
      setText(next);
      return true;
    } else if (char && !key.ctrl && !key.meta) {
      const next = currentText + char;
      textRef.current = next;
      setText(next);
      return true;
    }

    return false;
  }

  return {
    selectedIndex,
    text,
    selected: PICKER_OPTIONS[selectedIndex],
    handleInput,
  };
}
