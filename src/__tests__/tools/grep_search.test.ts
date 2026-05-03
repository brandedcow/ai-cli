import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  registry,
  createToolContext,
  setSpawnSafe,
} from '../../tools/index.js';
import { grepSearchTool } from '../../tools/handlers/grep_search.js';

const exec = async (name: string, input: Record<string, unknown>) => {
  const context = createToolContext(undefined, '/test');
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSpawnSafe((_cmd, _args) => ({
    stdout: 'file.ts:1:match line',
    stderr: '',
    exitCode: 0,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('grep_search tool', () => {
  it('returns matched lines on success', async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: 'src/foo.ts:10:function hello',
      stderr: '',
      exitCode: 0,
    }));
    const { ok, result } = await exec('grep_search', { pattern: 'hello' });
    expect(ok).toBe(true);
    expect(result).toContain('hello');
  });

  it("returns 'No matches found' when exit code is 1", async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: '',
      stderr: '',
      exitCode: 1,
    }));
    const { ok, result } = await exec('grep_search', {
      pattern: 'nonexistent',
    });
    expect(ok).toBe(true);
    expect(result).toBe('No matches found');
  });

  it('returns error when exit code > 1', async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: '',
      stderr: 'rg: some error',
      exitCode: 2,
    }));
    const { ok, result } = await exec('grep_search', { pattern: 'test' });
    expect(ok).toBe(false);
    expect(result).toContain('rg: some error');
  });

  it('returns fallback error message when stderr is empty and exitCode > 1', async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: '',
      stderr: '',
      exitCode: 2,
    }));
    const { ok, result } = await exec('grep_search', { pattern: 'test' });
    expect(ok).toBe(false);
    expect(result).toBeTruthy();
  });

  it('truncates results when exceeding max_results', async () => {
    const lines = Array.from(
      { length: 10 },
      (_, i) => `file.ts:${i}:line${i}`
    ).join('\n');
    setSpawnSafe((_cmd, _args) => ({
      stdout: lines,
      stderr: '',
      exitCode: 0,
    }));
    const { ok, result } = await exec('grep_search', {
      pattern: 'line',
      max_results: 3,
    });
    expect(ok).toBe(true);
    expect(result).toContain('truncated');
  });

  it('passes file_glob to the search command', async () => {
    let capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs = args;
      return { stdout: 'match', stderr: '', exitCode: 0 };
    });
    await exec('grep_search', { pattern: 'test', file_glob: '*.ts' });
    // Should contain the glob somewhere in args
    expect(capturedArgs.join(' ')).toContain('*.ts');
  });

  it('passes custom path to search in', async () => {
    let capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs = args;
      return { stdout: 'match', stderr: '', exitCode: 0 };
    });
    await exec('grep_search', { pattern: 'test', path: '/custom/path' });
    expect(capturedArgs).toContain('/custom/path');
  });

  it('uses case-sensitive flag when case_sensitive is true', async () => {
    let capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs = args;
      return { stdout: 'match', stderr: '', exitCode: 0 };
    });
    await exec('grep_search', { pattern: 'Test', case_sensitive: true });
    expect(capturedArgs.join(' ')).toContain('case-sensitive');
  });

  it('uses case-insensitive flag when case_sensitive is false', async () => {
    let capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs = args;
      return { stdout: 'match', stderr: '', exitCode: 0 };
    });
    await exec('grep_search', { pattern: 'test', case_sensitive: false });
    expect(capturedArgs.join(' ')).toContain('ignore-case');
  });
});

describe('grep_search tool label', () => {
  it('returns label with pattern only', () => {
    const label = grepSearchTool.label!({ pattern: 'hello' });
    expect(label).toBe("search 'hello'");
  });

  it('returns label with file_glob', () => {
    const label = grepSearchTool.label!({
      pattern: 'hello',
      file_glob: '*.ts',
    });
    expect(label).toContain('*.ts');
  });

  it('returns label with path', () => {
    const label = grepSearchTool.label!({
      pattern: 'hello',
      path: '/some/path',
    });
    expect(label).toContain('in /some/path');
  });

  it('returns label with both file_glob and path', () => {
    const label = grepSearchTool.label!({
      pattern: 'hello',
      file_glob: '*.ts',
      path: '/src',
    });
    expect(label).toContain('*.ts');
    expect(label).toContain('in /src');
  });
});
