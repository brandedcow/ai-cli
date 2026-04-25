import { useState, useCallback, useRef, useMemo } from "react";
import { 
  loadPersona, 
  listPersonas, 
  removePersona as removePersonaFs, 
  getPersonaFilePath, 
  saveInterviewPersona, 
  extractPersonaFromLLMOutput, 
  PERSONA_INTERVIEW_SYSTEM_PROMPT,
  type Persona 
} from "../../core/persona.js";
import { streamInterview } from "../../core/chat.js";
import type { AppEvent, AppEventWithoutId } from "../../types/events.js";
import type { ContextManager } from "../../core/context.js";
import type { ChatMessage } from "../components/Message.js";

interface PersonaCreationState {
  name: string;
  interviewMessages: ChatMessage[];
}

export interface PersonaLifecycle {
  persona: Persona | undefined;
  personaCreation: PersonaCreationState | null;
  availablePersonas: { name: string; description?: string }[];
  streamingContent: string;
  isLoading: boolean;
  switchPersona: (name: string, contextManager: ContextManager) => string;
  startInterview: (name: string) => void;
  runInterviewTurn: (
    userInput: string, 
    model: string, 
    provider: string, 
    pushEvent: (event: AppEventWithoutId) => void
  ) => Promise<void>;
  cancelInterview: () => void;
  removePersona: (name: string, contextManager: ContextManager) => string;
  refreshPersonas: () => void;
}

export function usePersonaLifecycle(initialPersona?: Persona): PersonaLifecycle {
  const [persona, setPersona] = useState<Persona | undefined>(initialPersona);
  const [personaCreation, setPersonaCreation] = useState<PersonaCreationState | null>(null);
  const personaCreationRef = useRef<PersonaCreationState | null>(null);

  const [streamingContent, setStreamingContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [personaItems, setPersonaItems] = useState(() =>
    listPersonas().map((name) => {
      try {
        const p = loadPersona(name);
        return { name, description: p.description };
      } catch {
        return { name };
      }
    })
  );

  const refreshPersonas = useCallback(() => {
    setPersonaItems(
      listPersonas().map((name) => {
        try {
          const p = loadPersona(name);
          return { name, description: p.description };
        } catch {
          return { name };
        }
      })
    );
  }, []);

  const availablePersonas = useMemo(() => personaItems, [personaItems]);

  const switchPersona = useCallback((name: string, contextManager: ContextManager) => {
    const next = loadPersona(name);
    setPersona(next);
    contextManager.updatePersona(next);
    return `Persona switched to "${next.name}".${next.prompt ? `\n${next.prompt}` : ""}`;
  }, []);

  const startInterview = useCallback((name: string) => {
    const initialState: PersonaCreationState = { name, interviewMessages: [] };
    personaCreationRef.current = initialState;
    setPersonaCreation(initialState);
    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setStreamingContent("");
  }, []);

  const cancelInterview = useCallback(() => {
    abortControllerRef.current?.abort();
    personaCreationRef.current = null;
    setPersonaCreation(null);
    setIsLoading(false);
    setStreamingContent("");
  }, []);

  const runInterviewTurn = useCallback(
    async (
      userInput: string,
      model: string,
      provider: string,
      pushEvent: (event: AppEventWithoutId) => void
    ) => {
      if (!personaCreationRef.current) return;
      const { name: personaName, interviewMessages } = personaCreationRef.current;

      let updatedMessages = interviewMessages;
      if (userInput) {
        const userMsg: ChatMessage = { role: "user", content: userInput };
        pushEvent({ type: "user", text: userInput });
        updatedMessages = [...interviewMessages, userMsg];
      }
      
      personaCreationRef.current = { name: personaName, interviewMessages: updatedMessages };
      setPersonaCreation({ name: personaName, interviewMessages: updatedMessages });


      setIsLoading(true);
      setStreamingContent("");
      abortControllerRef.current = new AbortController();

      try {
        const { text: reply } = await streamInterview(
          updatedMessages.map((m) => ({ role: m.role, content: m.content })),
          model,
          PERSONA_INTERVIEW_SYSTEM_PROMPT,
          provider,
          (token, isThinking) => {
            if (!isThinking) setStreamingContent((prev) => prev + token);
          },
          abortControllerRef.current.signal
        );

        if (abortControllerRef.current.signal.aborted) return;

        if (reply) {
          const assistantMsg: ChatMessage = { role: "assistant", content: reply };
          pushEvent({ type: "assistant", text: reply });

          const extracted = extractPersonaFromLLMOutput(reply);
          if (extracted) {
            const filepath = saveInterviewPersona(personaName, extracted.raw);
            setPersona(extracted.persona);
            personaCreationRef.current = null;
            setPersonaCreation(null);
            refreshPersonas();
            pushEvent({ 
              type: "assistant", 
              text: `Persona "${personaName}" created at ${filepath} and activated.` 
            });
          } else {
            const nextMessages = [...updatedMessages, assistantMsg];
            personaCreationRef.current = { name: personaName, interviewMessages: nextMessages };
            setPersonaCreation({ name: personaName, interviewMessages: nextMessages });
          }
        }
      } catch (err) {
        if (abortControllerRef.current.signal.aborted) return;
        pushEvent({ 
          type: "assistant", 
          text: `Error during interview: ${err instanceof Error ? err.message : String(err)}` 
        });
      } finally {
        setIsLoading(false);
        setStreamingContent("");
      }
    },
    [refreshPersonas]
  );

  const removePersona = useCallback((name: string, contextManager: ContextManager) => {
    removePersonaFs(name);
    if (persona?.name === name) {
      setPersona(undefined);
      contextManager.updatePersona(undefined);
    }
    refreshPersonas();
    return `Persona "${name}" removed.`;
  }, [persona, refreshPersonas]);

  return useMemo(() => ({
    persona,
    personaCreation,
    availablePersonas,
    streamingContent,
    isLoading,
    switchPersona,
    startInterview,
    runInterviewTurn,
    cancelInterview,
    removePersona,
    refreshPersonas,
  }), [persona, personaCreation, availablePersonas, streamingContent, isLoading, switchPersona, startInterview, runInterviewTurn, cancelInterview, removePersona, refreshPersonas]);
}

