import { listSkillsWithSource } from "../../core/skills.js";
import type { SkillLifecycle } from "../hooks/useSkillLifecycle.js";
import type { SkillsPanelState } from "../hooks/useSkillsPanel.js";

export function skillsCommand(
  skill: Pick<SkillLifecycle, "refreshSkills">,
  skillsPanel: Pick<SkillsPanelState, "open">,
): void {
  const fresh = listSkillsWithSource();
  skill.refreshSkills();
  skillsPanel.open(fresh);
}
