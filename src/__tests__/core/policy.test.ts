import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { loadPolicies, evaluateTool, type PolicySet } from "../../core/policy.js";

// ---------------------------------------------------------------------------
// Mock fs so tests don't touch disk
// ---------------------------------------------------------------------------

vi.mock("fs", async () => {
  const actual = await vi.importActual<typeof import("fs")>("fs");
  return {
    ...actual,
    readFileSync: vi.fn(() => { throw new Error("ENOENT"); }),
  };
});

import { readFileSync } from "fs";

const mockReadFileSync = vi.mocked(readFileSync);

beforeEach(() => {
  mockReadFileSync.mockImplementation(() => { throw new Error("ENOENT"); });
});

afterEach(() => {
  vi.resetAllMocks();
});

// ---------------------------------------------------------------------------
// loadPolicies
// ---------------------------------------------------------------------------

describe("loadPolicies", () => {
  it("returns empty object when no policy files exist", () => {
    const result = loadPolicies("/home/user/.ai-cli", "/project");
    expect(result).toEqual({});
  });

  it("loads global policies when present", () => {
    mockReadFileSync.mockImplementation((path) => {
      if (String(path).includes(".ai-cli/policies.json")) {
        return JSON.stringify({ strict: { defaultAction: "deny", allow: ["read_file"] } });
      }
      throw new Error("ENOENT");
    });

    const result = loadPolicies("/home/user/.ai-cli", "/project");
    expect(result["strict"]).toBeDefined();
    expect(result["strict"].defaultAction).toBe("deny");
  });

  it("local policies win over global on name conflict", () => {
    mockReadFileSync.mockImplementation((path) => {
      const p = String(path);
      if (p.includes("/.ai-cli/policies.json") && !p.includes("/project")) {
        return JSON.stringify({ shared: { defaultAction: "allow" } });
      }
      if (p.includes("/project/.ai-cli/policies.json")) {
        return JSON.stringify({ shared: { defaultAction: "deny" } });
      }
      throw new Error("ENOENT");
    });

    const result = loadPolicies("/home/user/.ai-cli", "/project");
    // local "deny" wins over global "allow"
    expect(result["shared"].defaultAction).toBe("deny");
  });

  it("handles malformed JSON gracefully", () => {
    mockReadFileSync.mockImplementation(() => "not valid json {{");
    const result = loadPolicies("/home/user/.ai-cli", "/project");
    expect(result).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// evaluateTool — mode checks (hard invariants)
// ---------------------------------------------------------------------------

describe("evaluateTool — plan mode", () => {
  const emptyPolicies: PolicySet = {};

  it("blocks write_file in plan mode", () => {
    const result = evaluateTool("write_file", "plan", emptyPolicies);
    expect(result?.action).toBe("block");
  });

  it("allows read_file in plan mode", () => {
    const result = evaluateTool("read_file", "plan", emptyPolicies);
    expect(result?.action).toBe("approve");
  });

  it("mode block overrides persona allow policy", () => {
    const policies: PolicySet = {
      permissive: { defaultAction: "allow" },
    };
    const result = evaluateTool("write_file", "plan", policies, "permissive");
    expect(result?.action).toBe("block");
  });
});

describe("evaluateTool — auto mode", () => {
  const emptyPolicies: PolicySet = {};

  it("prompts for run_shell_command in auto mode", () => {
    const result = evaluateTool("run_shell_command", "auto", emptyPolicies);
    expect(result).toBeUndefined();
  });

  it("auto-approves safe tools with no policy", () => {
    const result = evaluateTool("read_file", "auto", emptyPolicies);
    expect(result?.action).toBe("approve");
  });

  it("prompts for destructive tools even when persona policy is permissive", () => {
    const policies: PolicySet = {
      permissive: { defaultAction: "allow" },
    };
    const result = evaluateTool("pkg_manager", "auto", policies, "permissive");
    expect(result).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// evaluateTool — persona policy
// ---------------------------------------------------------------------------

describe("evaluateTool — persona policy (normal mode)", () => {
  it("deny list blocks tool", () => {
    const policies: PolicySet = {
      auditor: { defaultAction: "allow", deny: ["write_file"] },
    };
    const result = evaluateTool("write_file", "normal", policies, "auditor");
    expect(result?.action).toBe("block");
  });

  it("allow list approves tool", () => {
    const policies: PolicySet = {
      readonly: { defaultAction: "deny", allow: ["read_file"] },
    };
    const result = evaluateTool("read_file", "normal", policies, "readonly");
    expect(result?.action).toBe("approve");
  });

  it("defaultAction deny blocks unlisted tool", () => {
    const policies: PolicySet = {
      strict: { defaultAction: "deny" },
    };
    const result = evaluateTool("shell_exec", "normal", policies, "strict");
    expect(result?.action).toBe("block");
  });

  it("defaultAction allow approves unlisted tool", () => {
    const policies: PolicySet = {
      open: { defaultAction: "allow" },
    };
    const result = evaluateTool("shell_exec", "normal", policies, "open");
    expect(result?.action).toBe("approve");
  });

  it("unknown persona name falls through to prompt user (returns undefined)", () => {
    const policies: PolicySet = {};
    const result = evaluateTool("shell_exec", "normal", policies, "nonexistent");
    expect(result).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// evaluateTool — normal mode, no policy
// ---------------------------------------------------------------------------

describe("evaluateTool — normal mode, no policy", () => {
  it("returns undefined to prompt user when no policy matches", () => {
    const result = evaluateTool("shell_exec", "normal", {});
    expect(result).toBeUndefined();
  });

  it("returns undefined even for potentially dangerous tools in normal mode", () => {
    const result = evaluateTool("write_file", "normal", {});
    expect(result).toBeUndefined();
  });
});
