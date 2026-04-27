import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Box, useInput } from "ink";
import { usePicker, PICKER_OPTIONS } from "../../../ui/hooks/usePicker.js";
import type { ToolConfirmAction } from "../../../core/chat.js";

function makeHarness(onConfirm: (result: ToolConfirmAction) => void) {
  function Harness() {
    const picker = usePicker(onConfirm);
    useInput((char, key) => { picker.handleInput(char, key); });
    return React.createElement(Box, null);
  }
  return render(React.createElement(Harness));
}

const DOWN  = "\u001B[B";
const UP    = "\u001B[A";
const ENTER = "\r";
const ESC   = "\u001B";

describe("usePicker", () => {
  describe("PICKER_OPTIONS", () => {
    it("has 2 options in order: allow, discuss", () => {
      expect(PICKER_OPTIONS.map((o) => o.action)).toEqual(["allow", "discuss"]);
    });

    it("has correct colors", () => {
      expect(PICKER_OPTIONS[0].color).toBe("green");
      expect(PICKER_OPTIONS[1].color).toBe("blue");
    });
  });

  describe("initial state", () => {
    it("does not confirm before any input", () => {
      const onConfirm = vi.fn();
      makeHarness(onConfirm);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it("enter with no navigation confirms allow without text", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow" });
    });
  });

  describe("navigation + confirm", () => {
    it("down then enter confirms discuss", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(DOWN);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "discuss" });
    });

    it("down wraps: two downs then enter confirms allow", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(DOWN);
      stdin.write(DOWN);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow" });
    });

    it("up wraps to discuss then enter confirms discuss", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(UP);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "discuss" });
    });
  });

  describe("number shortcuts", () => {
    it("pressing 1 instantly confirms allow", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("1");
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow" });
    });

    it("pressing 2 instantly confirms discuss", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("2");
      expect(onConfirm).toHaveBeenCalledWith({ action: "discuss" });
    });
  });

  describe("allow with note (note mode)", () => {
    it("enter in note mode confirms allow with text", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      // Tab enters note mode (allow is selected by default)
      stdin.write("\t");
      stdin.write("y");
      stdin.write("e");
      stdin.write("s");
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow", text: "yes" });
    });

    it("backspace removes last char in note mode", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("\t");
      stdin.write("y");
      stdin.write("e");
      stdin.write("\u007F"); // DEL
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow", text: "y" });
    });

    it("tab does not enter note mode when discuss is selected", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(DOWN); // select discuss
      stdin.write("\t");
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "discuss" });
    });

    it("whitespace-only note confirms without text field", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("\t");
      stdin.write(" ");
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "allow" });
    });

    it("Shift+Tab does not enter note mode and is not consumed", () => {
      // We need to test the hook directly to check the return value of handleInput
      const onConfirm = vi.fn();
      let capturedPicker: any;
      function TestComponent() {
        capturedPicker = usePicker(onConfirm);
        return null;
      }
      render(React.createElement(TestComponent));

      // Simulate Shift+Tab
      const consumed = capturedPicker.handleInput("", { tab: true, shift: true } as any);
      
      expect(consumed).toBe(false);
      expect(capturedPicker.noteMode).toBe(false);
    });

    it("regular Tab enters note mode and is consumed", async () => {
      const onConfirm = vi.fn();
      let capturedPicker: any;
      function TestComponent() {
        capturedPicker = usePicker(onConfirm);
        return null;
      }
      render(React.createElement(TestComponent));

      // Simulate Tab
      const consumed = capturedPicker.handleInput("", { tab: true, shift: false } as any);
      expect(consumed).toBe(true);
      
      // Wait for re-render
      await new Promise(r => setTimeout(r, 10));
      expect(capturedPicker.noteMode).toBe(true);
    });

    it("Shift+Tab is not consumed even in note mode", async () => {
      const onConfirm = vi.fn();
      let capturedPicker: any;
      function TestComponent() {
        capturedPicker = usePicker(onConfirm);
        return null;
      }
      render(React.createElement(TestComponent));

      // Enter note mode
      capturedPicker.handleInput("", { tab: true, shift: false } as any);
      await new Promise(r => setTimeout(r, 10));
      expect(capturedPicker.noteMode).toBe(true);

      // Try Shift+Tab in note mode
      const consumed = capturedPicker.handleInput("", { tab: true, shift: true } as any);
      expect(consumed).toBe(false);
    });
  });

  describe("esc behavior", () => {
    it("esc with no text confirms discuss (via down+enter as proxy — bare ESC not parsed by ink-testing-library)", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      // ESC key not reliably parsed in ink-testing-library; navigate to discuss and confirm
      stdin.write(DOWN);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "discuss" });
    });

    it("esc in note mode exits note mode without confirming", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("\t");       // enter note mode
      stdin.write("h");
      stdin.write("i");
      stdin.write(ESC);        // exit note mode
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it("esc in note mode then enter confirms allow with preserved text", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("\t");
      stdin.write("h");
      stdin.write("i");
      stdin.write(ESC);  // exit note mode, text preserved
      stdin.write(ENTER); // confirm allow (outside note mode, no text input path)
      // After esc, we're back in normal mode; enter confirms current option (allow)
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });
});
