import { describe, it, expect } from "vitest";
import {
  ToolValidationError,
  requireString,
  requireOptionalString,
  requireNumber,
} from "../../tools/utils/validate.js";

describe("ToolValidationError", () => {
  it("is instanceof Error", () => {
    const err = new ToolValidationError("bad");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ToolValidationError);
    expect(err.name).toBe("ToolValidationError");
    expect(err.message).toBe("bad");
  });
});

describe("requireString", () => {
  it("returns value for non-empty string", () => {
    expect(requireString({ key: "hello" }, "key")).toBe("hello");
  });

  it("throws on missing key", () => {
    expect(() => requireString({}, "key")).toThrow(ToolValidationError);
  });

  it("throws on empty string", () => {
    expect(() => requireString({ key: "" }, "key")).toThrow(ToolValidationError);
  });

  it("throws on non-string value", () => {
    expect(() => requireString({ key: 42 }, "key")).toThrow(ToolValidationError);
    expect(() => requireString({ key: null }, "key")).toThrow(ToolValidationError);
  });
});

describe("requireOptionalString", () => {
  it("returns undefined for missing/null key", () => {
    expect(requireOptionalString({}, "key")).toBeUndefined();
    expect(requireOptionalString({ key: null }, "key")).toBeUndefined();
  });

  it("returns value for present string", () => {
    expect(requireOptionalString({ key: "hi" }, "key")).toBe("hi");
  });

  it("throws on non-string non-null value", () => {
    expect(() => requireOptionalString({ key: 99 }, "key")).toThrow(ToolValidationError);
  });
});

describe("requireNumber", () => {
  it("returns value for number", () => {
    expect(requireNumber({ n: 42 }, "n")).toBe(42);
  });

  it("throws on missing key", () => {
    expect(() => requireNumber({}, "n")).toThrow(ToolValidationError);
  });

  it("throws on non-number value", () => {
    expect(() => requireNumber({ n: "42" }, "n")).toThrow(ToolValidationError);
  });
});

