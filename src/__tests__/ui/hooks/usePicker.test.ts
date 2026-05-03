import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render } from "ink-testing-library";
import { Box, useInput } from "ink";
import { usePicker, PICKER_OPTIONS } from "../../../ui/hooks/usePicker.js";
import type { ToolConfirmAction } from "../../../providers/types.js";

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

describe("usePicker", () => {
  describe("PICKER_OPTIONS", () => {
    it("has 2 options in order: approve, trust", () => {
      expect(PICKER_OPTIONS.map((o) => o.action)).toEqual(["approve", "trust"]);
    });

    it("has correct colors", () => {
      expect(PICKER_OPTIONS[0].color).toBe("green");
      expect(PICKER_OPTIONS[1].color).toBe("blue");
    });

    it("has correct labels", () => {
      expect(PICKER_OPTIONS[0].label).toBe("Allow once");
      expect(PICKER_OPTIONS[1].label).toBe("Allow for this session");
    });
  });

  describe("initial state", () => {
    it("does not confirm before any input", () => {
      const onConfirm = vi.fn();
      makeHarness(onConfirm);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it("enter with no navigation confirms approve", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "approve" });
    });
  });

  describe("navigation + confirm", () => {
    it("down then enter confirms trust", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(DOWN);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "trust" });
    });

    it("down wraps: two downs then enter confirms approve", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(DOWN);
      stdin.write(DOWN);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "approve" });
    });

    it("up wraps to trust then enter confirms trust", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write(UP);
      stdin.write(ENTER);
      expect(onConfirm).toHaveBeenCalledWith({ action: "trust" });
    });
  });

  describe("number shortcuts", () => {
    it("pressing 1 instantly confirms approve", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("1");
      expect(onConfirm).toHaveBeenCalledWith({ action: "approve" });
    });

    it("pressing 2 instantly confirms trust", () => {
      const onConfirm = vi.fn();
      const { stdin } = makeHarness(onConfirm);
      stdin.write("2");
      expect(onConfirm).toHaveBeenCalledWith({ action: "trust" });
    });
  });

  describe("esc behavior", () => {
    it("esc confirms decline", () => {
      const onConfirm = vi.fn();
      let capturedPicker: ReturnType<typeof usePicker>;
      function TestComponent() {
        capturedPicker = usePicker(onConfirm);
        return null;
      }
      render(React.createElement(TestComponent));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial Key shape for test
      capturedPicker!.handleInput("", { escape: true } as any);
      expect(onConfirm).toHaveBeenCalledWith({ action: "decline" });
    });
  });

  describe("shift+tab passthrough", () => {
    it("Shift+Tab is not consumed", () => {
      const onConfirm = vi.fn();
      let capturedPicker: ReturnType<typeof usePicker>;
      function TestComponent() {
        capturedPicker = usePicker(onConfirm);
        return null;
      }
      render(React.createElement(TestComponent));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- partial Key shape for test
      const consumed = capturedPicker!.handleInput("", { tab: true, shift: true } as any);
      expect(consumed).toBe(false);
      expect(onConfirm).not.toHaveBeenCalled();
    });
  });
});
