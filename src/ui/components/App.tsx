import React, { useState, useCallback, useRef, useMemo, useEffect } from "react";
import { readFileSync } from "fs";
import { resolve } from "path";
import { Box, Text, useApp, useInput, useStdout } from "ink";
import { InfoBar, InterviewModeBar } from "./InfoBar.js";
import { ContextMenu } from "./ContextMenu.js";
import { SkillsPanel } from "./SkillsPanel.js";
import { MenuPicker } from "./MenuPicker.js";
import { ChatScrollRegion } from "./ChatScrollRegion.js";
import { ActiveToolOverlay } from "./ActiveToolOverlay.js";
import { useSlashMenu } from "../hooks/useSlashMenu.js";
import { usePersonaMenu } from "../hooks/usePersonaMenu.js";
import { usePersonaSubcommandMenu } from "../hooks/usePersonaSubcommandMenu.js";
import { useContextMenu } from "../hooks/useContextMenu.js";
import { useFileMenu } from "../hooks/useFileMenu.js";
import { useSkillsPanel } from "../hooks/useSkillsPanel.js";
import { useChatManager } from "../hooks/useChatManager.js";
import { useToolCoordinator } from "../hooks/useToolCoordinator.js";
import { usePersonaLifecycle } from "../hooks/usePersonaLifecycle.js";
import { useSkillLifecycle } from "../hooks/useSkillLifecycle.js";
import { ALL_COMMANDS } from "../../core/commands.js";
import { listPersonas, loadPersona } from "../../core/chat.js";
import { type ContextUsage, type SegmentKey } from "../../core/context.js";
import { getPersonaFilePath } from "../../core/persona.js";
import { loadSkill, listSkillsWithSource } from "../../core/skills.js";
import { getToolsDisplay } from "../../tools/index.js";
import { inferLanguage } from "../../utils/files.js";
import type { AppProps, AppMode } from "../types.js";

export function App({ model, provider, persona: initialPersona, contextManager }: AppProps) {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const columns = stdout?.columns ?? 80;

  const [mode, setMode] = useState<AppMode>("normal");

  const chat = useChatManager();
  const tools = useToolCoordinator(mode);
  const persona = usePersonaLifecycle(initialPersona);
  const skill = useSkillLifecycle();

  const [inputValue, setInputValue] = useState("");
  const [tabResetKey, setTabResetKey] = useState(0);
  const contextManagerRef = useRef(contextManager);

  const [contextUsage, setContextUsage] = useState<ContextUsage>(() =>
    contextManager.getUsage([])
  );
  const [clearCount, setClearCount] = useState(0);
  const contextMenu = useContextMenu();
  const skillsPanel = useSkillsPanel();

  // Refresh context usage at turn boundaries
  useEffect(() => {
    if (!chat.isLoading && !persona.isLoading) {
      setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
    }
  }, [chat.isLoading, persona.isLoading, chat.llmMessages]);

  // Sync plan mode segment with context manager
  useEffect(() => {
    contextManagerRef.current.setPlanMode(mode === "plan");
    setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const slashMenu = useSlashMenu(inputValue, skill.skillCommands);
  const fileMenu = useFileMenu(inputValue);
  const personaSubMenu = usePersonaSubcommandMenu(inputValue);
  const personaMenu = usePersonaMenu(inputValue, persona.availablePersonas);

  const handleConfirm = useCallback((result: import("../../providers/types.js").ToolConfirmAction) => {
    tools.handleConfirm(result, chat.pushEvent);
  }, [tools, chat.pushEvent]);

  const handleCancel = useCallback(() => {
    if (chat.isLoading) {
      const restored = chat.cancelTurn();
      setInputValue(restored);
    }
    if (persona.isLoading) {
      persona.cancelInterview();
    }
    tools.cancelPending();
  }, [chat, persona, tools]);

  const handleChange = useCallback(
    (value: string) => {
      if (value.includes("@")) {
        fileMenu.handleInputChange(value, setInputValue);
      } else {
        slashMenu.handleInputChange(value, setInputValue);
      }
    },
    [slashMenu, fileMenu],
  );

  const expandFileRefs = useCallback((text: string): string => {
    return text.replace(/@([^\s@]+)/g, (match, filePath: string) => {
      try {
        const abs = resolve(process.cwd(), filePath);
        const content = readFileSync(abs, "utf8");
        const lang = inferLanguage(filePath);
        return `[file: ${filePath}]\n\`\`\`${lang}\n${content}\n\`\`\``;
      } catch {
        return match;
      }
    });
  }, []);

  const handleSlashCommand = useCallback(
    (commandName: string, args: string = "") => {
      const pushMsg = (text: string) =>
        chat.pushEvent({ type: "assistant", text });

      switch (commandName) {
        case "exit":
          exit();
          break;
        case "clear":
          console.clear();
          process.stdout.write("\x1B[3J\x1B[H");
          chat.clearHistory(contextManagerRef.current);
          setContextUsage(contextManagerRef.current.getUsage([]));
          setClearCount((c) => c + 1);
          break;
        case "context":
          if (!chat.isLoading) contextMenu.open();
          break;
        case "skills": {
          const fresh = listSkillsWithSource();
          skill.refreshSkills();
          skillsPanel.open(fresh);
          break;
        }
        case "help":
          pushMsg(ALL_COMMANDS.map((c) => `/${c.name} — ${c.description}`).join("\n"));
          break;
        case "model":
          pushMsg(`Model: ${model}\nProvider: ${provider}`);
          break;
        case "tools":
          pushMsg(getToolsDisplay());
          break;
        case "persona": {
          const parts = args.trim().split(/\s+/);
          const sub = parts[0]?.toLowerCase();
          const name = parts.slice(1).join(" ").trim();

          if (sub === "use") {
            if (!name) { pushMsg("Usage: /persona use <name>"); break; }
            try {
              const msg = persona.switchPersona(name, contextManagerRef.current);
              setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
              pushMsg(msg);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else if (sub === "add") {
            if (!name) { pushMsg("Usage: /persona add <name>"); break; }
            pushMsg(`Starting persona interview for "${name}". Type /cancel to abort.`);
            persona.startInterview(name);
            void persona.runInterviewTurn("", model, provider, chat.pushEvent);
          } else if (sub === "edit") {
            if (!name) { pushMsg("Usage: /persona edit <name>"); break; }
            try {
              const p = loadPersona(name);
              const filepath = getPersonaFilePath(name);
              const content = `# Persona: ${p.name}\n# File: ${filepath}\n\nname: ${p.name}\n${p.description !== undefined ? `description: "${p.description}"\n` : ""}prompt: |\n  ${p.prompt.replace(/\n/g, "\n  ")}`;
              pushMsg(`Persona file for "${name}":\n\n${content}\n\nAsk me to make changes and I'll show you the updated YAML to save.`);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else if (sub === "remove") {
            if (!name) { pushMsg("Usage: /persona remove <name>"); break; }
            try {
              const msg = persona.removePersona(name, contextManagerRef.current);
              setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
              pushMsg(msg);
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else {
            const names = listPersonas();
            if (names.length === 0) {
              pushMsg(`No personas found in ~/.ai-cli/personas/\n\nCreate one with: /persona add <name>`);
            } else {
              const lines = names.map((n) => {
                const star = persona.persona?.name === n ? "* " : "  ";
                try {
                  const p = loadPersona(n);
                  const desc = p.description ?? (p.prompt ? p.prompt.split(".")[0] : "");
                  return `${star}${n}${desc ? ` — ${desc}` : ""}`;
                } catch {
                  return `${star}${n}`;
                }
              });
              pushMsg(`Available personas:\n${lines.join("\n")}\n\nCommands: /persona use <name> | /persona add <name> | /persona edit <name> | /persona remove <name>`);
            }
          }
          break;
        }
        default: {
          const found = skill.availableSkills.find((s) => s.name === commandName);
          if (found) {
            try {
              const s = loadSkill(commandName);
              const effectiveContent = args ? `${s.prompt}\n\n${args}` : s.prompt;
              chat.pushEvent({ type: "user", text: `/${commandName}${args ? ` ${args}` : ""}` });
              void chat.startTurn(
                `/${commandName}${args ? ` ${args}` : ""}`,
                effectiveContent,
                model,
                provider,
                contextManagerRef.current,
                tools.onToolConfirm
              );
            } catch (err) {
              pushMsg(String(err instanceof Error ? err.message : err));
            }
          } else {
            pushMsg(`Unknown command: /${commandName}`);
          }
        }
      }
    },
    [exit, chat, persona, skill, tools, model, provider, contextMenu, skillsPanel], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleSubmit = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;

      if (persona.personaCreation) {
        if (trimmed === "/cancel") {
          persona.cancelInterview();
          setInputValue("");
          chat.pushEvent({ type: "user", text: "/cancel" });
          chat.pushEvent({ type: "assistant", text: "Persona interview cancelled." });
          return;
        }
        setInputValue("");
        void persona.runInterviewTurn(trimmed, model, provider, chat.pushEvent);
        return;
      }

      if (trimmed.startsWith("/")) {
        const parts = trimmed.slice(1).split(" ");
        const commandName = parts[0].toLowerCase();
        const args = parts.slice(1).join(" ");
        handleSlashCommand(commandName, args);
        setInputValue("");
        return;
      }

      if (trimmed.toLowerCase() === "exit") {
        exit();
        return;
      }

      setInputValue("");
      const expanded = expandFileRefs(trimmed);
      void chat.startTurn(trimmed, expanded, model, provider, contextManagerRef.current, tools.onToolConfirm);
    },
    [persona, chat, tools, model, provider, exit, expandFileRefs, handleSlashCommand],
  );

  useInput(
    (char, key) => {
      // Shift-Tab sends \x1b[Z; ink maps it to key.shift=true + key.tab=true
      if (key.tab && key.shift) {
        setMode((prev) => prev === "normal" ? "plan" : prev === "plan" ? "auto" : "normal");
        return;
      }

      if (key.escape) {
        if (chat.isLoading || persona.isLoading) {
          handleCancel();
        }
        if (slashMenu.isOpen) slashMenu.close();
        if (fileMenu.isOpen) fileMenu.close();
        if (personaSubMenu.isOpen) personaSubMenu.close();
        if (personaMenu.isOpen) personaMenu.close();
        if (skillsPanel.isOpen) skillsPanel.close();
        if (contextMenu.isOpen) contextMenu.close();
        return;
      }

      if (skillsPanel.isOpen) {
        if (key.upArrow) { skillsPanel.moveUp(); return; }
        if (key.downArrow) { skillsPanel.moveDown(skillsPanel.skills.length); return; }
        if (key.return) {
          const s = skillsPanel.getSelectedSkill();
          if (s) {
            skillsPanel.close();
            setInputValue(`/${s.name} `);
            setTabResetKey((k) => k + 1);
          }
          return;
        }
        return;
      }

      if (contextMenu.isOpen) {
        if (key.upArrow) { contextMenu.moveUp(); return; }
        if (key.downArrow) { contextMenu.moveDown(contextMenu.totalItems); return; }
        if (key.return) {
          if (contextMenu.selectedIndex === 3) { // Trim row
            if (contextMenu.trimInputActive) {
              contextMenu.executeTrim(contextManagerRef.current, chat);
              setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
            } else {
              contextMenu.toggleTrim();
            }
          }
          return;
        }
        if (char === " ") {
          const keys: SegmentKey[] = ["claudeMd", "persona", "tools"];
          const segKey = keys[contextMenu.selectedIndex];
          if (segKey) {
            contextManagerRef.current.toggleSegment(segKey);
            setContextUsage(contextManagerRef.current.getUsage(chat.llmMessages));
          }
          return;
        }
        if (contextMenu.trimInputActive) {
          contextMenu.handleTrimInput(char, key);
          return;
        }
        return; // Don't allow other input when context menu is open
      }

      if (slashMenu.isOpen) {
        if (key.upArrow) { slashMenu.moveUp(); return; }
        if (key.downArrow) { slashMenu.moveDown(slashMenu.filteredCommands.length); return; }
        if (key.tab) {
          const cmd = slashMenu.getSelectedCommand();
          if (cmd) {
            setInputValue(`/${cmd.name}`);
            slashMenu.close(`/${cmd.name}`);
            setTabResetKey((k) => k + 1);
          }
          return;
        }
        if (key.return) {
          const cmd = slashMenu.getSelectedCommand();
          if (cmd && `/${cmd.name}` !== inputValue.trim()) {
            setInputValue("");
            slashMenu.close("");
            handleSlashCommand(cmd.name, "");
            return;
          }
        }
      }

      if (fileMenu.isOpen) {
        if (key.upArrow) { fileMenu.moveUp(); return; }
        if (key.downArrow) { fileMenu.moveDown(fileMenu.filteredFiles.length); return; }
        if (key.tab || key.return) {
          const file = fileMenu.getSelectedFile();
          if (file) {
            setInputValue((prev) => {
              const newVal = fileMenu.replaceAtQuery(prev, file);
              fileMenu.close(newVal);
              return newVal;
            });
            setTabResetKey((k) => k + 1);
            return;
          }
        }
      }

      if (personaSubMenu.isOpen) {
        if (key.upArrow) { personaSubMenu.moveUp(); return; }
        if (key.downArrow) { personaSubMenu.moveDown(personaSubMenu.filteredItems.length); return; }
        if (key.return) {
          const name = personaSubMenu.getSelectedName();
          if (name && !inputValue.endsWith(`${name} `)) {
            const newVal = `/persona ${name} `;
            setInputValue(newVal);
            personaSubMenu.close(newVal);
            return;
          }
        }
      }

      if (personaMenu.isOpen) {
        if (key.upArrow) { personaMenu.moveUp(); return; }
        if (key.downArrow) { personaMenu.moveDown(personaMenu.filteredItems.length); return; }
        if (key.return) {
          const name = personaMenu.getSelectedName();
          if (name && !inputValue.endsWith(name)) {
            setInputValue("");
            personaMenu.close("");
            handleSlashCommand("persona", `use ${name}`);
            return;
          }
        }
      }

    },
    { isActive: true },
  );

  const activeMenu = useMemo(() => {
    if (slashMenu.isOpen) {
      return (
        <MenuPicker
          items={slashMenu.filteredCommands}
          selectedIndex={slashMenu.selectedIndex}
          renderItem={(cmd, isSelected) => (
            <Box>
              <Text color="cyan" bold={isSelected}>{isSelected ? "› " : "  "}</Text>
              <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>{"/" + cmd.name}</Text>
              <Text color="gray">{" — " + cmd.description}</Text>
            </Box>
          )}
        />
      );
    }
    if (fileMenu.isOpen) {
      return (
        <MenuPicker
          items={fileMenu.filteredFiles}
          selectedIndex={fileMenu.selectedIndex}
          renderItem={(file, isSelected) => (
            <Box>
              <Text color="cyan" bold={isSelected}>{isSelected ? "› " : "  "}</Text>
              <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>{file.relativePath}</Text>
            </Box>
          )}
        />
      );
    }
    if (personaSubMenu.isOpen) {
      return (
        <MenuPicker
          items={personaSubMenu.filteredItems}
          selectedIndex={personaSubMenu.selectedIndex}
          renderItem={(item, isSelected) => (
            <Box>
              <Text color="cyan" bold={isSelected}>{isSelected ? "› " : "  "}</Text>
              <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>{item.name}</Text>
              {item.description && <Text color="gray">{" — " + item.description}</Text>}
            </Box>
          )}
        />
      );
    }
    if (personaMenu.isOpen) {
      return (
        <MenuPicker
          items={personaMenu.filteredItems}
          selectedIndex={personaMenu.selectedIndex}
          renderItem={(item, isSelected) => (
            <Box>
              <Text color="cyan" bold={isSelected}>{isSelected ? "› " : "  "}</Text>
              <Text bold={isSelected} color={isSelected ? "cyan" : "white"}>{item.name}</Text>
              {item.description && <Text color="gray">{" — " + item.description}</Text>}
            </Box>
          )}
        />
      );
    }
    if (skillsPanel.isOpen) {
      return (
        <SkillsPanel
          skills={skillsPanel.skills}
          selectedIndex={skillsPanel.selectedIndex}
        />
      );
    }
    if (contextMenu.isOpen) {
      return (
        <ContextMenu
          usage={contextUsage}
          selectedIndex={contextMenu.selectedIndex}
          trimInputActive={contextMenu.trimInputActive}
          trimInputValue={contextMenu.trimInputValue}
        />
      );
    }
    return null;
  }, [slashMenu, fileMenu, personaSubMenu, personaMenu, skillsPanel, contextMenu, contextUsage]);

  return (
    <Box flexDirection="column" width={columns}>
      <ChatScrollRegion
        key={clearCount}
        events={chat.events}
        committedCount={chat.committedCount}
        streamingContent={chat.streamingContent || persona.streamingContent}
        streamingThought={chat.streamingThought}
        isLoading={chat.isLoading || persona.isLoading}
      />

      {activeMenu}

      {!skillsPanel.isOpen && !contextMenu.isOpen && (
        <ActiveToolOverlay
          pendingConfirm={tools.pendingConfirm}
          onConfirm={handleConfirm}
          inputValue={inputValue}
          onChange={handleChange}
          onSubmit={handleSubmit}
          isLoading={chat.isLoading || persona.isLoading}
          inputResetKey={tabResetKey}
        />
      )}

      {persona.personaCreation ? (
        <InterviewModeBar name={persona.personaCreation.name} />
      ) : (
        <InfoBar
          model={model}
          persona={persona.persona?.name}
          usage={contextUsage}
          mode={mode}
        />
      )}
    </Box>
  );
}
