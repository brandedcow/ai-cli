import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { gitReaderTool } from '../../tools/handlers/git_reader.js';
import { createToolContext } from '../../tools/index.js';

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    spawnSync: vi.fn(),
  };
});

import { spawnSync } from 'child_process';
const mockSpawnSync = vi.mocked(spawnSync);

function makeContext(cwd = '/test/repo') {
  return createToolContext(undefined, cwd);
}

describe('git_reader tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawnSync.mockReturnValue({
      stdout: 'M  file.ts\n',
      stderr: '',
      status: 0,
      pid: 1234,
      output: [],
      signal: null,
      error: undefined,
    } as ReturnType<typeof spawnSync>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has correct definition name', () => {
    expect(gitReaderTool.definition.name).toBe('git_reader');
  });

  it('label returns formatted git command', () => {
    expect(gitReaderTool.label!({ operation: 'status' })).toBe('git status');
    expect(gitReaderTool.label!({ operation: 'log', args: '--oneline' })).toBe(
      'git log --oneline'
    );
  });

  it('runs git status with --short by default', async () => {
    const context = makeContext();
    await gitReaderTool.execute(context, { operation: 'status' });

    expect(mockSpawnSync).toHaveBeenCalledWith(
      'git',
      ['status', '--short'],
      expect.objectContaining({ cwd: '/test/repo' })
    );
  });

  it('runs git log with --oneline -20 by default', async () => {
    const context = makeContext();
    await gitReaderTool.execute(context, { operation: 'log' });

    expect(mockSpawnSync).toHaveBeenCalledWith(
      'git',
      ['log', '--oneline', '-20'],
      expect.anything()
    );
  });

  it('passes custom args to git operation', async () => {
    const context = makeContext();
    await gitReaderTool.execute(context, { operation: 'diff', args: 'HEAD~1' });

    expect(mockSpawnSync).toHaveBeenCalledWith(
      'git',
      ['diff', 'HEAD~1'],
      expect.anything()
    );
  });

  it('returns stdout on success', async () => {
    mockSpawnSync.mockReturnValue({
      stdout: ' M file.ts\n',
      stderr: '',
      status: 0,
      pid: 1,
      output: [],
      signal: null,
      error: undefined,
    } as ReturnType<typeof spawnSync>);

    const context = makeContext();
    const result = await gitReaderTool.execute(context, {
      operation: 'status',
    });
    expect(result.isError).toBeFalsy();
    expect(result.content).toContain('file.ts');
  });

  it('returns error when git exits with non-zero status', async () => {
    mockSpawnSync.mockReturnValue({
      stdout: '',
      stderr: 'fatal: not a git repository',
      status: 128,
      pid: 1,
      output: [],
      signal: null,
      error: undefined,
    } as ReturnType<typeof spawnSync>);

    const context = makeContext();
    const result = await gitReaderTool.execute(context, {
      operation: 'status',
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('not a git repository');
  });

  it('returns error when spawnSync returns an error object', async () => {
    mockSpawnSync.mockReturnValue({
      stdout: '',
      stderr: '',
      status: null,
      pid: 1,
      output: [],
      signal: null,
      error: new Error('git not found'),
    } as ReturnType<typeof spawnSync>);

    const context = makeContext();
    const result = await gitReaderTool.execute(context, {
      operation: 'status',
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('git not found');
  });

  it('returns (no output) when stdout is empty and status is 0', async () => {
    mockSpawnSync.mockReturnValue({
      stdout: '',
      stderr: '',
      status: 0,
      pid: 1,
      output: [],
      signal: null,
      error: undefined,
    } as ReturnType<typeof spawnSync>);

    const context = makeContext();
    const result = await gitReaderTool.execute(context, {
      operation: 'status',
    });
    expect(result.isError).toBeFalsy();
    expect(result.content).toBe('(no output)');
  });

  it('parses quoted arguments correctly', async () => {
    const context = makeContext();
    await gitReaderTool.execute(context, {
      operation: 'log',
      args: '--grep="fix bug" --oneline',
    });

    const calls = mockSpawnSync.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const args = calls[0][1] as string[];
    // Quoted content is preserved as part of the arg (e.g. --grep=fix bug stays together)
    expect(args).toContain('--grep=fix bug');
    expect(args).toContain('--oneline');
  });

  it('denies access to paths outside workspace', async () => {
    const context = makeContext('/test/repo');
    const result = await gitReaderTool.execute(context, {
      operation: 'show',
      args: '../../../etc/passwd',
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain('Access denied');
  });

  it('truncates output longer than 1000 lines', async () => {
    const longOutput = Array.from({ length: 1500 }, (_, i) => `line ${i}`).join(
      '\n'
    );
    mockSpawnSync.mockReturnValue({
      stdout: longOutput,
      stderr: '',
      status: 0,
      pid: 1,
      output: [],
      signal: null,
      error: undefined,
    } as ReturnType<typeof spawnSync>);

    const context = makeContext();
    const result = await gitReaderTool.execute(context, { operation: 'log' });
    expect(result.content).toContain('truncated');
  });
});
