import { useState, useRef } from "react";
import type { Key } from "ink";
import type { ToolConfirmAction } from "../../providers/types.js";

export type PickerAction = "approve" | "trust";

export interface PickerOption {
  label: string;
  action: PickerAction;
  color: string;
}

export const PICKER_OPTIONS: PickerOption[] = [
  { label: "Allow once",            action: "approve", color: "green" },
  { label: "Allow for this session", action: "trust",   color: "blue"  },
];

export interface UsePickerReturn {
  selectedIndex: number;
  selected: PickerOption;
  /** Call from your own useInput handler; returns true if the event was consumed. */
  handleInput: (char: string, key: Key) => boolean;
}

export function usePicker(onConfirm: (result: ToolConfirmAction) => void): UsePickerReturn {
  const [selectedIndex, setSelectedIndex] = useState(0);
  // Sync ref during render so event handlers always read the latest value without
  // stale closures when sequential key events (e.g. nav then confirm) fire in the
  // same synchronous batch before a re-render.
  const selectedIndexRef = useRef(selectedIndex);
  // eslint-disable-next-line react-hooks/refs -- intentional: sync ref during render for event handler access
  selectedIndexRef.current = selectedIndex;

  function handleInput(char: string, key: Key): boolean {
    const currentIndex = selectedIndexRef.current;

    // Number shortcuts
    if (char === "1" && !key.ctrl && !key.meta) {
      onConfirm({ action: "approve" });
      return true;
    }
    if (char === "2" && !key.ctrl && !key.meta) {
      onConfirm({ action: "trust" });
      return true;
    }

    if (key.upArrow) {
      const next = (currentIndex - 1 + PICKER_OPTIONS.length) % PICKER_OPTIONS.length;
      selectedIndexRef.current = next;
      setSelectedIndex(next);
      return true;
    }
    if (key.downArrow) {
      const next = (currentIndex + 1) % PICKER_OPTIONS.length;
      selectedIndexRef.current = next;
      setSelectedIndex(next);
      return true;
    }
    if (key.return) {
      onConfirm({ action: PICKER_OPTIONS[currentIndex].action });
      return true;
    }
    if (key.escape) {
      onConfirm({ action: "decline" });
      return true;
    }

    // Allow Shift+Tab to bubble up for mode switching
    if (key.tab && key.shift) {
      return false;
    }

    return false;
  }

  return {
    selectedIndex,
    selected: PICKER_OPTIONS[selectedIndex],
    handleInput,
  };
}
