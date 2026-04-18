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

    it("calls onConfirm(true) on 'y'", () => {
      const onConfirm = vi.fn();
      const { stdin } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "f.txt",
          content: "x",
          onConfirm,
        })
      );
      stdin.write("y");
      expect(onConfirm).toHaveBeenCalledWith(true);
    });

    it("calls onConfirm(false) on 'n'", () => {
      const onConfirm = vi.fn();
      const { stdin } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "f.txt",
          content: "x",
          onConfirm,
        })
      );
      stdin.write("n");
      expect(onConfirm).toHaveBeenCalledWith(false);
    });

    it("calls onConfirm(false) on 'N'", () => {
      const onConfirm = vi.fn();
      const { stdin } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "f.txt",
          content: "x",
          onConfirm,
        })
      );
      stdin.write("N");
      expect(onConfirm).toHaveBeenCalledWith(false);
    });
  });

  describe("scroll", () => {
    beforeEach(() => {
      vi.mocked(readFileSync).mockImplementation(() => { throw new Error("ENOENT"); });
    });

    it("shows scroll info when content exceeds viewport", () => {
      const longContent = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
      const { lastFrame } = render(
        React.createElement(FileWriteConfirmBar, {
          path: "big.txt",
          content: longContent,
          onConfirm: vi.fn(),
        })
      );
      expect(lastFrame()).toContain("of 20");
    });

    it("shows line count when content fits in viewport", () => {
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
