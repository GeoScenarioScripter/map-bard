import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it, expect, vi } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { compileProject } from '../compile/compile.js';
import { loadProjectV2, recordProjectCompilation } from './format-v2.js';

const change = vi.hoisted(() => ({
  onRead: (_path: unknown): Promise<void> => Promise.resolve(void _path),
}));
vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...fs,
    readFile: async (...args: Parameters<typeof fs.readFile>) => {
      await change.onRead(args[0]);
      return fs.readFile(...args);
    },
  };
});

it.each([2, 3])('does not attach a compile record to a newer lock (read %i)', async (when) => {
  const root = await mkdtemp(join(tmpdir(), 'mb-record-'));
  try {
    await cp(resolve('../../fixtures/v3-foundation/project'), root, { recursive: true });
    const loaded = await loadProjectV2(root);
    if (!loaded.ok) throw Error(JSON.stringify(loaded.diagnostics));
    const compiled = compileProject(loaded.value, STAGE1_CAPABILITIES);
    if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
    // The loader resolves symlinks and Windows path casing before reading the lock.
    const file = join(loaded.value.root, 'mapbard.lock.json');
    const edited = JSON.parse(await readFile(file, 'utf8'));
    edited.revision++;
    const saved = JSON.stringify(edited);
    let reads = 0;
    change.onRead = async (path) => {
      if (typeof path === 'string' && resolve(path) === file && ++reads === when)
        await writeFile(file, saved);
    };
    const result = await recordProjectCompilation(root, compiled.value);
    expect(reads).toBe(when);
    expect(result.diagnostics[0]?.code).toBe('INPUT_STALE');
    expect(await readFile(file, 'utf8')).toBe(saved);
    expect((await readdir(root)).filter((f) => f.startsWith('.mapbard-lock-'))).toEqual([]);
  } finally {
    change.onRead = async () => {};
    await rm(root, { recursive: true, force: true });
  }
});
