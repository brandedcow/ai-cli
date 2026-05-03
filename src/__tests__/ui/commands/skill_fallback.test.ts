import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../core/skills.js', () => ({
  loadSkill: vi.fn(),
}));

import { skillFallbackCommand } from '../../../ui/commands/skill_fallback.js';
import { loadSkill } from '../../../core/skills.js';
import type { ContextManager } from '../../../core/context.js';

const mockLoadSkill = vi.mocked(loadSkill);

function makeChat() {
  return {
    pushEvent: vi.fn(),
    startTurn: vi.fn().mockResolvedValue(undefined),
  };
}

function makeSkill(names: string[]) {
  return {
    availableSkills: names.map((name) => ({
      name,
      prompt: `prompt for ${name}`,
      source: 'global' as const,
      description: '',
    })),
  };
}

const mockContextManager = {} as ContextManager;
const mockOnToolConfirm = vi.fn();
const MODEL = 'claude-3-5-sonnet-20241022';
const PROVIDER = 'anthropic';

describe('skillFallbackCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls startTurn when skill is found and loaded successfully', () => {
    mockLoadSkill.mockReturnValue({
      name: 'myskill',
      prompt: 'do the thing',
      source: 'global',
      description: '',
    });
    const chat = makeChat();
    const skill = makeSkill(['myskill']);

    skillFallbackCommand(
      'myskill',
      '',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.startTurn).toHaveBeenCalledOnce();
    expect(chat.startTurn).toHaveBeenCalledWith(
      '/myskill',
      'do the thing',
      MODEL,
      PROVIDER,
      mockContextManager,
      mockOnToolConfirm
    );
    expect(chat.pushEvent).not.toHaveBeenCalled();
  });

  it('appends args to prompt when args are provided', () => {
    mockLoadSkill.mockReturnValue({
      name: 'myskill',
      prompt: 'do the thing',
      source: 'global',
      description: '',
    });
    const chat = makeChat();
    const skill = makeSkill(['myskill']);

    skillFallbackCommand(
      'myskill',
      'with extra args',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.startTurn).toHaveBeenCalledWith(
      '/myskill with extra args',
      'do the thing\n\nwith extra args',
      MODEL,
      PROVIDER,
      mockContextManager,
      mockOnToolConfirm
    );
  });

  it('pushes error event when skill not found in availableSkills', () => {
    const chat = makeChat();
    const skill = makeSkill(['otherskill']);

    skillFallbackCommand(
      'unknownskill',
      '',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.pushEvent).toHaveBeenCalledWith({
      type: 'assistant',
      text: 'Unknown command: /unknownskill',
    });
    expect(chat.startTurn).not.toHaveBeenCalled();
  });

  it('pushes error event when loadSkill throws an Error', () => {
    mockLoadSkill.mockImplementation(() => {
      throw new Error('Skill not found on disk');
    });
    const chat = makeChat();
    const skill = makeSkill(['myskill']);

    skillFallbackCommand(
      'myskill',
      '',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.pushEvent).toHaveBeenCalledWith({
      type: 'assistant',
      text: 'Skill not found on disk',
    });
    expect(chat.startTurn).not.toHaveBeenCalled();
  });

  it('pushes error event when loadSkill throws a non-Error', () => {
    mockLoadSkill.mockImplementation(() => {
      throw 'string error';
    });
    const chat = makeChat();
    const skill = makeSkill(['myskill']);

    skillFallbackCommand(
      'myskill',
      '',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.pushEvent).toHaveBeenCalledWith({
      type: 'assistant',
      text: 'string error',
    });
  });

  it('handles empty availableSkills list', () => {
    const chat = makeChat();
    const skill = makeSkill([]);

    skillFallbackCommand(
      'anyskill',
      '',
      chat,
      skill,
      mockOnToolConfirm,
      MODEL,
      PROVIDER,
      mockContextManager
    );

    expect(chat.pushEvent).toHaveBeenCalledWith({
      type: 'assistant',
      text: 'Unknown command: /anyskill',
    });
  });
});
