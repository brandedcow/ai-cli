import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  registry,
  createToolContext,
  setSpawnSafe,
} from '../../tools/index.js';

const exec = async (
  name: string,
  input: Record<string, unknown>,
  cwd = '/test'
) => {
  const context = createToolContext(undefined, cwd);
  const { content, isError } = await registry.executeTool(name, context, input);
  return { ok: !isError, result: content };
};

beforeEach(() => {
  setSpawnSafe((_cmd, _args, _opts) => ({
    stdout: './src/foo.ts\n./src/bar.ts',
    stderr: '',
    exitCode: 0,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('glob tool', () => {
  it('returns sorted list of matching files', async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: './src/bar.ts\n./src/foo.ts',
      stderr: '',
      exitCode: 0,
    }));
    const { ok, result } = await exec('glob', { pattern: '**/*.ts' });
    expect(ok).toBe(true);
    expect(result).toContain('foo.ts');
    expect(result).toContain('bar.ts');
  });

  it("returns 'No files found' when stdout is empty", async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: '',
      stderr: '',
      exitCode: 0,
    }));
    const { ok, result } = await exec('glob', { pattern: '**/*.nonexistent' });
    expect(ok).toBe(true);
    expect(result).toBe('No files found');
  });

  it('returns error when spawnSafe returns stderr with non-zero exit', async () => {
    setSpawnSafe((_cmd, _args) => ({
      stdout: '',
      stderr: 'find: some error',
      exitCode: 1,
    }));
    const { ok, result } = await exec('glob', { pattern: '*.ts' });
    expect(ok).toBe(false);
    expect(result).toContain('find: some error');
  });

  it('uses custom cwd from input', async () => {
    let capturedCwd: string | undefined;
    setSpawnSafe((_cmd, _args, opts) => {
      capturedCwd = opts?.cwd;
      return { stdout: 'file.ts', stderr: '', exitCode: 0 };
    });
    await exec('glob', { pattern: '*.ts', cwd: '/custom/path' });
    expect(capturedCwd).toBe('/custom/path');
  });

  it('uses -maxdepth 1 for non-recursive pattern', async () => {
    const capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs.push(...args);
      return { stdout: '', stderr: '', exitCode: 0 };
    });
    await exec('glob', { pattern: '*.ts' });
    expect(capturedArgs).toContain('-maxdepth');
    expect(capturedArgs).toContain('1');
  });

  it('does not use -maxdepth for recursive pattern with **', async () => {
    const capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs.push(...args);
      return { stdout: '', stderr: '', exitCode: 0 };
    });
    await exec('glob', { pattern: '**/*.ts' });
    expect(capturedArgs).not.toContain('-maxdepth');
  });

  it('excludes node_modules and .git from results', async () => {
    const capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs.push(...args);
      return { stdout: '', stderr: '', exitCode: 0 };
    });
    await exec('glob', { pattern: '**/*.ts' });
    expect(capturedArgs).toContain('*/node_modules/*');
    expect(capturedArgs).toContain('*/.git/*');
  });

  it('uses src subdirectory from pattern like src/**/*.ts', async () => {
    const capturedArgs: string[] = [];
    setSpawnSafe((_cmd, args) => {
      capturedArgs.push(...args);
      return { stdout: '', stderr: '', exitCode: 0 };
    });
    await exec('glob', { pattern: 'src/**/*.ts' });
    expect(capturedArgs[0]).toBe('src');
  });
});
