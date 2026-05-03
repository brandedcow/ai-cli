import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_HOME = join(
  tmpdir(),
  `ai-cli-plans-test-${Math.random().toString(36).slice(2)}`
);

vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('os')>();
  return {
    ...actual,
    homedir: () => TEST_HOME,
  };
});

import { savePlanToFile } from '../../utils/plans.js';

describe('utils/plans - savePlanToFile', () => {
  const plansDir = join(TEST_HOME, '.ai-cli', 'plans');

  afterEach(() => {
    if (fs.existsSync(TEST_HOME)) {
      fs.rmSync(TEST_HOME, { recursive: true, force: true });
    }
  });

  it("creates the plans directory if it doesn't exist", () => {
    expect(fs.existsSync(plansDir)).toBe(false);
    savePlanToFile('# Test Plan');
    expect(fs.existsSync(plansDir)).toBe(true);
  });

  it('writes the content to a file', () => {
    const content = '# My Plan\n\nStep 1: do something';
    savePlanToFile(content);
    const files = fs.readdirSync(plansDir);
    expect(files.length).toBe(1);
    const written = fs.readFileSync(join(plansDir, files[0]), 'utf-8');
    expect(written).toBe(content);
  });

  it('returns the file path', () => {
    const filePath = savePlanToFile('plan content');
    expect(filePath).toContain(plansDir);
    expect(filePath).toMatch(/pn-.*\.md$/);
  });

  it('generates a timestamped filename with pn- prefix', () => {
    const filePath = savePlanToFile('test');
    const filename = filePath.split('/').pop()!;
    expect(filename).toMatch(/^pn-.*\.md$/);
  });

  it('handles empty content', () => {
    const filePath = savePlanToFile('');
    const written = fs.readFileSync(filePath, 'utf-8');
    expect(written).toBe('');
  });
});
