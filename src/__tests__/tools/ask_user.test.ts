import { describe, it, expect } from 'vitest';
import { askUserTool } from '../../tools/handlers/ask_user.js';
import { createToolContext } from '../../tools/index.js';

describe('ask_user tool', () => {
  it('has correct definition name', () => {
    expect(askUserTool.definition.name).toBe('ask_user');
  });

  it('label returns formatted question', () => {
    expect(askUserTool.label!({ question: 'What is your name?' })).toBe(
      'ask: What is your name?'
    );
  });

  it('execute returns error result when called outside runner flow', async () => {
    const context = createToolContext();
    const result = await askUserTool.execute(context, { question: 'test?' });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('ask_user');
    expect(result.content).toContain('no response received');
  });
});
