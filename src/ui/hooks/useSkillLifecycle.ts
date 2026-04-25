import { useState, useCallback, useMemo, useRef } from "react";
import { 
  loadSkill, 
  listSkills, 
  saveSkill, 
  getSkillFilePath, 
  generateSkillStarter, 
  type Skill 
} from "../../core/skills.js";
import { streamInterview } from "../../core/chat.js";
import type { AppEvent, AppEventWithoutId } from "../../types/events.js";

export interface SkillLifecycle {
  availableSkills: { name: string; description?: string }[];
  skillCommands: { name: string; description: string }[];
  streamingContent: string;
  isLoading: boolean;
  runSkillGeneration: (
    name: string, 
    model: string, 
    provider: string, 
    pushEvent: (event: AppEventWithoutId) => void
  ) => Promise<void>;
  cancelGeneration: () => void;
  refreshSkills: () => void;
}

export function useSkillLifecycle(): SkillLifecycle {
  const [skillItems, setSkillItems] = useState<{ name: string; description?: string }[]>(() =>
    listSkills().map((name) => {
      try {
        const s = loadSkill(name);
        return { name, description: s.description };
      } catch {
        return { name };
      }
    })
  );

  const [streamingContent, setStreamingContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const refreshSkills = useCallback(() => {
    setSkillItems(
      listSkills().map((name) => {
        try {
          const s = loadSkill(name);
          return { name, description: s.description };
        } catch {
          return { name };
        }
      })
    );
  }, []);

  const availableSkills = useMemo(() => skillItems, [skillItems]);

  const skillCommands = useMemo(
    () => availableSkills.map((s) => ({ name: s.name, description: s.description ?? "skill" })),
    [availableSkills]
  );

  const cancelGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setStreamingContent("");
  }, []);

  const runSkillGeneration = useCallback(
    async (
      name: string,
      model: string,
      provider: string,
      pushEvent: (event: AppEventWithoutId) => void
    ) => {
      const systemPrompt = `You are a skill prompt generator for an AI CLI tool. Given a skill name, output ONLY a concise prompt body (3–6 sentences) that will be prepended to the user's next message. The prompt should give the AI specific instructions for that task. Output nothing else — no markdown headers, no frontmatter, no explanation.`;
      
      setIsLoading(true);
      setStreamingContent("");
      abortControllerRef.current = new AbortController();

      let body = "";
      try {
        const { text } = await streamInterview(
          [{ role: "user", content: `Generate a skill prompt body for a skill named: ${name}` }],
          model,
          systemPrompt,
          provider,
          (token, isThinking) => {
            if (!isThinking) setStreamingContent((prev) => prev + token);
          },
          abortControllerRef.current.signal
        );
        if (abortControllerRef.current.signal.aborted) return;
        body = text.trim();
      } catch {
        body = generateSkillStarter(name).split("---\n\n")[1]?.trim() ?? "";
      }

      if (!body) {
        body = generateSkillStarter(name).split("---\n\n")[1]?.trim() ?? `You are an expert. Apply your ${name} expertise to the user's request.`;
      }

      const firstLine = body.split("\n")[0] ?? `${name} skill.`;
      const content = `---\nname: ${name}\ndescription: >\n  ${firstLine}\n---\n\n${body}\n`;

      try {
        saveSkill(name, content);
        refreshSkills();
        const filePath = getSkillFilePath(name);
        pushEvent({ 
          type: "assistant", 
          text: `Skill "${name}" created at ${filePath}\nInvoke with /${name}` 
        });
      } catch (err) {
        pushEvent({ 
          type: "assistant", 
          text: `Failed to save skill: ${err instanceof Error ? err.message : String(err)}` 
        });
      } finally {
        setIsLoading(false);
        setStreamingContent("");
      }
    },
    [refreshSkills]
  );

  return useMemo(() => ({
    availableSkills,
    skillCommands,
    streamingContent,
    isLoading,
    runSkillGeneration,
    cancelGeneration,
    refreshSkills,
  }), [availableSkills, skillCommands, streamingContent, isLoading, runSkillGeneration, cancelGeneration, refreshSkills]);
}

