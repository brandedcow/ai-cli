import { useState, useRef } from "react";
import type { Key } from "ink";
import type { ToolConfirmAction } from "../../core/chat.js";

export type PickerAction = "allow" | "discuss";

export interface PickerOption {
  label: string;
  action: PickerAction;
  color: string;
  hint: string;
}

export const PICKER_OPTIONS: PickerOption[] = [
  { label: "Allow",   action: "allow",   color: "green", hint: "Note" },
  { label: "Discuss", action: "discuss", color: "blue",  hint: "" },
];

export interface UsePickerReturn {
  selectedIndex: number;
  text: string;
  noteMode: boolean;
  selected: PickerOption;
  /** Call from your own useInput handler; returns true if the event was consumed. */
  handleInput: (char: string, key: Key) => boolean;
}

export function usePicker(onConfirm: (result: ToolConfirmAction) => void): UsePickerReturn {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [text, setText] = useState("");
  const [noteMode, setNoteMode] = useState(false);

  // Refs mirror state so handleInput always reads current values (no stale closures).
  const selectedIndexRef = useRef(selectedIndex);
  const textRef = useRef(text);
  const noteModeRef = useRef(noteMode);

  selectedIndexRef.current = selectedIndex;
  textRef.current = text;
  noteModeRef.current = noteMode;

  function handleInput(char: string, key: Key): boolean {
    const currentIndex = selectedIndexRef.current;
    const currentText = textRef.current;
    const inNoteMode = noteModeRef.current;

    if (inNoteMode) {
      if (key.escape) {
        noteModeRef.current = false;
        setNoteMode(false);
        return true;
      } else if (key.return) {
        const t = currentText.trim();
        onConfirm(t ? { action: "allow", text: t } : { action: "allow" });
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

    // Normal mode
    const numIndex = ["1", "2"].indexOf(char);
    if (numIndex !== -1 && !key.ctrl && !key.meta) {
      const opt = PICKER_OPTIONS[numIndex];
      if (opt) {
        if (opt.action === "allow") {
          const t = currentText.trim();
          onConfirm(t ? { action: "allow", text: t } : { action: "allow" });
        } else {
          onConfirm({ action: "discuss" });
        }
        return true;
      }
    }

    // Tab enters note mode only when allow is selected
    if (key.tab) {
      if (!key.shift) {
        if (PICKER_OPTIONS[currentIndex].action === "allow") {
          noteModeRef.current = true;
          setNoteMode(true);
        }
        return true;
      }
      // Allow Shift+Tab to bubble up for mode switching
      return false;
    } else if (key.upArrow) {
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
      if (PICKER_OPTIONS[currentIndex].action === "allow") {
        const t = currentText.trim();
        onConfirm(t ? { action: "allow", text: t } : { action: "allow" });
      } else {
        onConfirm({ action: "discuss" });
      }
      return true;
    } else if (key.escape) {
      onConfirm({ action: "discuss" });
      return true;
    }

    return false;
  }

  return {
    selectedIndex,
    text,
    noteMode,
    selected: PICKER_OPTIONS[selectedIndex],
    handleInput,
  };
}
