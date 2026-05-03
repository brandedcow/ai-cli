import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const { mockFsState } = vi.hoisted(() => ({
  mockFsState: { shouldFailMkdir: false },
}));

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    mkdirSync: (path: string, opts?: object) => {
      if (mockFsState.shouldFailMkdir) throw new Error('Permission denied');
      return actual.mkdirSync(path, opts);
    },
  };
});

import { saveMemoryTool } from '../../tools/handlers/save_memory.js';
import { createToolContext } from '../../tools/index.js';

describe('save_memory tool', () => {
  const testCwd = join(
    tmpdir(),
    `ai-cli-save-memory-test-${Math.random().toString(36).slice(2)}`
  );

  afterEach(() => {
    mockFsState.shouldFailMkdir = false;
    if (fs.existsSync(testCwd)) {
      fs.rmSync(testCwd, { recursive: true, force: true });
    }
  });

  it('has correct definition name', () => {
    expect(saveMemoryTool.definition.name).toBe('save_memory');
  });

  it('label returns formatted key', () => {
    expect(saveMemoryTool.label!({ key: 'project_notes' })).toBe(
      'save memory: project_notes'
    );
  });

  it('saves content to the memory directory', async () => {
    fs.mkdirSync(testCwd, { recursive: true });
    const context = createToolContext(undefined, testCwd);
    const result = await saveMemoryTool.execute(context, {
      key: 'my_notes',
      content: 'important info',
    });

    expect(result.isError).toBeFalsy();
    expect(result.content).toContain('my_notes');

    const memoryFile = join(testCwd, '.ai-cli', 'memory', 'my_notes.md');
    expect(fs.existsSync(memoryFile)).toBe(true);
    expect(fs.readFileSync(memoryFile, 'utf-8')).toBe('important info');
  });

  it('sanitizes special characters in key', async () => {
    fs.mkdirSync(testCwd, { recursive: true });
    const context = createToolContext(undefined, testCwd);
    await saveMemoryTool.execute(context, {
      key: 'my/key!name',
      content: 'data',
    });

    // Special chars replaced with _
    const memoryFile = join(testCwd, '.ai-cli', 'memory', 'my_key_name.md');
    expect(fs.existsSync(memoryFile)).toBe(true);
  });

  it("creates memory directory if it doesn't exist", async () => {
    fs.mkdirSync(testCwd, { recursive: true });
    const memoryDir = join(testCwd, '.ai-cli', 'memory');
    expect(fs.existsSync(memoryDir)).toBe(false);

    const context = createToolContext(undefined, testCwd);
    await saveMemoryTool.execute(context, { key: 'test', content: 'hello' });

    expect(fs.existsSync(memoryDir)).toBe(true);
  });

  it('returns error result when mkdir fails', async () => {
    fs.mkdirSync(testCwd, { recursive: true });
    mockFsState.shouldFailMkdir = true;

    const context = createToolContext(undefined, testCwd);
    const result = await saveMemoryTool.execute(context, {
      key: 'test',
      content: 'data',
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('Permission denied');
  });
});
