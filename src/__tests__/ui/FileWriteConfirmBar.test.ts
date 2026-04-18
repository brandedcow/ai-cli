import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render } from "ink-testing-library";

vi.mock("fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("fs")>();
  return { ...actual, readFileSync: vi.fn() };
});

const { readFileSync } = await import("fs");
const { FileWriteConfirmBar } = await import("../../ui/FileWriteConfirmBar.js");

describe("FileWriteConfirmBar", () => {
  beforeEach(() => {
    vi.mocked(readFileSync).mockReset();
  });

  describe("new file", () => {
    beforeEach(() => {
      vi.mocked(readFileSync).mockImplementation(() => { throw new Error("ENOENT"); });
    });

    it("shows [NEW FILE] label", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "new.txt",
          content: "hello\nworld",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("[NEW FILE]");
    });

    it("shows path in header", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "new.txt",
          content: "hello",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("new.txt");
    });

    it("shows all lines as additions", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "new.txt",
          content: "line one\nline two",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("+ line one");
    });

    it("shows all options in footer", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "new.txt",
          content: "hello",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("Allow");
      expect(lastFrame()).toContain("Discuss");
      expect(lastFrame()).toContain("Decline");
    });

    it("shows cursor on first option by default", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "new.txt",
          content: "hello",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("❯ Allow");
    });
  });

  describe("existing file", () => {
    beforeEach(() => {
      vi.mocked(readFileSync).mockReturnValue("old content\n");
    });

    it("shows [OVERWRITE] label", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "existing.txt",
          content: "new content\n",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("[OVERWRITE]");
    });
  });

  describe("keyboard input", () => {
    beforeEach(() => {
      vi.mocked(readFileSync).mockImplementation(() => { throw new Error("ENOENT"); });
    });

    it("does not call onConfirm before selection", () => {
      const onConfirm = vi.fn();
      render(
        React.createElement(FileWriteConfirmBar, {
          path: "f.txt",
          content: "x",
          onConfirm,
        })
      );
      expect(onConfirm).not.toHaveBeenCalled();
    });

  });

  describe("full diff display", () => {
    beforeEach(() => {
      vi.mocked(readFileSync).mockImplementation(() => { throw new Error("ENOENT"); });
    });

    it("shows all lines without truncation for large files", () => {
      const longContent = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "big.txt",
          content: longContent,
          onConfirm: vi.fn(),
        })
      );
      const frame = lastFrame()!;
      // All 20 lines rendered
      expect(frame).toContain("line 0");
      expect(frame).toContain("line 19");
      expect(frame).toContain("20 lines");
    });

    it("shows line count", () => {
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "small.txt",
          content: "one\ntwo\nthree",
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("3 lines");
    });
  });
});
