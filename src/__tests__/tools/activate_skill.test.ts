import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../core/skills.js', () => ({
  loadSkill: vi.fn(),
}));

import { activateSkillTool } from '../../tools/handlers/activate_skill.js';
import { loadSkill } from '../../core/skills.js';
import { createToolContext } from '../../tools/index.js';

const mockLoadSkill = vi.mocked(loadSkill);

describe('activate_skill tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('has correct definition name', () => {
    expect(activateSkillTool.definition.name).toBe('activate_skill');
  });

  it('label returns formatted name', () => {
    expect(activateSkillTool.label!({ name: 'code-review' })).toBe(
      'activate skill: code-review'
    );
  });

  it('returns skill prompt on success', async () => {
    mockLoadSkill.mockReturnValue({
      name: 'code-review',
      prompt: 'Review this code carefully',
      source: 'global',
      description: 'Code review skill',
    });

    const context = createToolContext();
    const result = await activateSkillTool.execute(context, {
      name: 'code-review',
    });

    expect(result.isError).toBeFalsy();
    expect(result.content).toContain('code-review');
    expect(result.content).toContain('Review this code carefully');
  });

  it('returns error result when loadSkill throws Error', async () => {
    mockLoadSkill.mockImplementation(() => {
      throw new Error('Skill not found: "missing-skill"');
    });

    const context = createToolContext();
    const result = await activateSkillTool.execute(context, {
      name: 'missing-skill',
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain('Skill not found');
  });

  it('returns error result when loadSkill throws non-Error', async () => {
    mockLoadSkill.mockImplementation(() => {
      throw 'unexpected failure';
    });

    const context = createToolContext();
    const result = await activateSkillTool.execute(context, {
      name: 'bad-skill',
    });

    expect(result.isError).toBe(true);
    expect(result.content).toBe('unexpected failure');
  });
});
