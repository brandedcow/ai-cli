import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock the SDK before any imports — hoisted by Vitest.
// Must use regular function (not arrow) so `new Anthropic()` works.
vi.mock("@anthropic-ai/sdk", () => {
  const Anthropic = vi.fn().mockImplementation(function (this: { _apiKey: string }, opts: { apiKey: string }) {
    this._apiKey = opts.apiKey;
  });
  return { default: Anthropic };
});

describe("getClient — env var validation", () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    exitSpy = vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
  });

  it("returns an Anthropic instance when key is set", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key";
    const { getClient } = await import("../../core/client.js");
    const client = getClient();
    expect(client).toBeDefined();
    expect((client as unknown as { _apiKey: string })._apiKey).toBe("test-key");
  });

  it("passes apiKey to Anthropic constructor", async () => {
    process.env.ANTHROPIC_API_KEY = "my-secret";
    const { getClient } = await import("../../core/client.js");
    getClient();
    const Anthropic = vi.mocked((await import("@anthropic-ai/sdk")).default);
    expect(Anthropic).toHaveBeenCalledWith({ apiKey: "my-secret" });
  });

  it("calls process.exit(1) when key is missing", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { getClient } = await import("../../core/client.js");
    expect(() => getClient()).toThrow("process.exit(1)");
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it("logs error message when key is missing", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const { getClient } = await import("../../core/client.js");
    try { getClient(); } catch { /* expected */ }
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("ANTHROPIC_API_KEY"));
  });
});

describe("getClient — singleton caching", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
  });

  it("returns the same instance on repeated calls (constructor called once)", async () => {
    vi.resetModules();
    process.env.ANTHROPIC_API_KEY = "cache-test";
    const { getClient } = await import("../../core/client.js");
    // Get the mock AFTER resetModules so we have the fresh instance
    const Anthropic = vi.mocked((await import("@anthropic-ai/sdk")).default);
    // Clear any call count accumulated during module initialization
    Anthropic.mockClear();
    const first = getClient();
    const second = getClient();
    expect(first).toBe(second);
    expect(Anthropic).toHaveBeenCalledTimes(1);
  });
});
