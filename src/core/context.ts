import { BASE_SYSTEM_PROMPT, MODEL_CONTEXT_WINDOWS, DEFAULT_CONTEXT_WINDOW, PLAN_MODE_PROMPT, loadClaudeMdWithPath } from "./config.js";
import { getToolsSummary } from "../tools/index.js";
import { buildRepoMap } from "./repo_map.js";
import { loadMemories } from "./memory.js";
import type { Persona } from "./persona.js";
import type { ProviderMessage } from "../providers/types.js";

export type SegmentKey = "claudeMd" | "persona" | "tools" | "repoMap";

export interface SegmentUsage {
  name: string;
  key: SegmentKey | "history";
  enabled: boolean;
  chars: number;
  tokens: number;
  pct: number; // 0–100, relative to full context window
}

export interface ContextUsage {
  segments: SegmentUsage[]; // system prompt segments (claudeMd, persona, tools)
  history: SegmentUsage;    // message history segment
  totalTokens: number;
  contextWindow: number;
  totalPct: number; // 0–100
}

export class ContextManager {
  private toggles: Record<SegmentKey, boolean> = {
    claudeMd: true,
    persona: true,
    tools: true,
    repoMap: true,
  };
  private claudeMdContent: string | null;
  private claudeMdPath: string | null;
  private personaPrompt: string | undefined;
  private customPrompt: string | undefined;
  private contextWindow: number;
  private planModeEnabled = false;
  private repoMapContent: string;
  private cwd: string;

  constructor(opts: {
    model: string;
    persona?: Persona;
    customPrompt?: string;
    cwd?: string;
  }) {
    this.cwd = opts.cwd ?? process.cwd();
    const loaded = loadClaudeMdWithPath();
    this.claudeMdContent = loaded?.content ?? null;
    this.claudeMdPath = loaded?.path ?? null;
    this.personaPrompt = opts.persona?.prompt;
    this.customPrompt = opts.customPrompt;
    this.contextWindow = MODEL_CONTEXT_WINDOWS[opts.model] ?? DEFAULT_CONTEXT_WINDOW;
    this.repoMapContent = buildRepoMap(this.cwd);
  }

  getClaudeMdPath(): string | null {
    return this.claudeMdPath;
  }

  getContextWindow(): number {
    return this.contextWindow;
  }

  toggleSegment(segment: SegmentKey): void {
    this.toggles[segment] = !this.toggles[segment];
  }

  getSegmentState(): Record<SegmentKey, boolean> {
    return { ...this.toggles };
  }

  /** Call when the active persona changes mid-session. */
  updatePersona(persona: Persona | undefined): void {
    this.personaPrompt = persona?.prompt;
  }

  setPlanMode(enabled: boolean): void {
    this.planModeEnabled = enabled;
  }

  /** Replaces buildSystemPrompt() — respects toggle state. */
  buildSystemPrompt(): string {
    const personaPrefix =
      this.toggles.persona && this.personaPrompt
        ? `${this.personaPrompt}\n\n`
        : "";
    const base =
      this.customPrompt ||
      (this.toggles.claudeMd && this.claudeMdContent) ||
      BASE_SYSTEM_PROMPT;
    const toolsSuffix = this.toggles.tools ? getToolsSummary() : "";
    const repoMapSuffix =
      this.toggles.repoMap && this.repoMapContent
        ? `\n\n${this.repoMapContent}`
        : "";
    const memorySuffix = loadMemories(this.cwd);
    const planModeSuffix = this.planModeEnabled ? PLAN_MODE_PROMPT : "";
    return `${personaPrefix}${base}${toolsSuffix}${repoMapSuffix}${memorySuffix}${planModeSuffix}`;
  }

  /** Estimate context usage. Messages are passed in (not stored internally). */
  getUsage(messages: ProviderMessage[]): ContextUsage {
    const cw = this.contextWindow;

    const claudeMdChars = this.claudeMdContent?.length ?? 0;
    const personaChars = this.personaPrompt?.length ?? 0;
    const toolsChars = getToolsSummary().length;

    const historyChars = messages.reduce((sum, m) => {
      if (typeof m.content === "string") return sum + m.content.length;
      return sum + JSON.stringify(m.content).length;
    }, 0);

    const toTokens = (chars: number) => Math.ceil(chars / 4);
    const toPct = (tokens: number) => Math.min(100, (tokens / cw) * 100);

    const repoMapChars = this.repoMapContent?.length ?? 0;

    const segments: SegmentUsage[] = [
      {
        name: "CLAUDE.md",
        key: "claudeMd",
        enabled: this.toggles.claudeMd,
        chars: claudeMdChars,
        tokens: toTokens(claudeMdChars),
        pct: toPct(toTokens(claudeMdChars)),
      },
      {
        name: "persona",
        key: "persona",
        enabled: this.toggles.persona,
        chars: personaChars,
        tokens: toTokens(personaChars),
        pct: toPct(toTokens(personaChars)),
      },
      {
        name: "tools",
        key: "tools",
        enabled: this.toggles.tools,
        chars: toolsChars,
        tokens: toTokens(toolsChars),
        pct: toPct(toTokens(toolsChars)),
      },
      {
        name: "repo map",
        key: "repoMap",
        enabled: this.toggles.repoMap,
        chars: repoMapChars,
        tokens: toTokens(repoMapChars),
        pct: toPct(toTokens(repoMapChars)),
      },
    ];

    const history: SegmentUsage = {
      name: "history",
      key: "history",
      enabled: true,
      chars: historyChars,
      tokens: toTokens(historyChars),
      pct: toPct(toTokens(historyChars)),
    };

    const activeSystemTokens = segments
      .filter((s) => s.enabled)
      .reduce((sum, s) => sum + s.tokens, 0);
    const totalTokens = activeSystemTokens + history.tokens;

    return {
      segments,
      history,
      totalTokens,
      contextWindow: cw,
      totalPct: toPct(totalTokens),
    };
  }

  /**
   * Trim message history to the last `keepLast` messages.
   * Ensures the result starts with a user turn (API requirement).
   */
  trimHistory(messages: ProviderMessage[], keepLast: number): ProviderMessage[] {
    if (keepLast <= 0) return [];
    if (messages.length <= keepLast) return messages;
    const trimmed = messages.slice(-keepLast);
    if (trimmed.length > 0 && trimmed[0]?.role === "assistant") {
      return trimmed.slice(1);
    }
    return trimmed;
  }


  /** System segments that have content — used for startup summary. */
  getStartupSegments(): SegmentUsage[] {
    return this.getUsage([]).segments.filter((s) => s.tokens > 0);
  }
}
