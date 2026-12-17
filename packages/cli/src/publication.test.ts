import { afterEach, describe, it, expect, vi } from 'vitest';
import { cp, mkdtemp, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { add, build } from './operations.js';
import { recordProjectCompilation } from '@mapbard/core';
import { writeCompiledBundle } from '@mapbard/renderer';

vi.mock('@mapbard/renderer', async (importOriginal) => {
  const renderer = await importOriginal<typeof import('@mapbard/renderer')>();
  return { ...renderer, writeCompiledBundle: vi.fn(renderer.writeCompiledBundle) };
});
vi.mock('@mapbard/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@mapbard/core')>();
  return { ...core, recordProjectCompilation: vi.fn(core.recordProjectCompilation) };
});

const fixture = resolve('../../fixtures/v3-foundation');
const scratch: string[] = [];
afterEach(async () => {
  vi.clearAllMocks();
  for (const dir of scratch.splice(0)) await rm(dir, { recursive: true, force: true });
});
async function contents(dir: string) {
  const hashes = new Map<string, string>();
  for (const name of await readdir(dir, { recursive: true })) {
    const path = join(dir, name);
    if ((await stat(path)).isFile())
      hashes.set(
        name,
        createHash('sha256')
          .update(await readFile(path))
          .digest('hex'),
      );
  }
  return hashes;
}
async function setup(published = true) {
  const root = await mkdtemp(join(tmpdir(), 'mb-race-'));
  scratch.push(root);
  await cp(join(fixture, 'project'), root, { recursive: true });
  const registration = await add(
    root,
    [join(fixture, 'panel.glb')],
    'panel',
    'Fixture',
    undefined,
    'CC0-1.0',
    'https://example.org/panel',
  );
  expect(registration.diagnostics).toEqual([]);
  const out = join(root, 'public');
  if (published) expect((await build(root, 'public', true)).result).toBeDefined();
  const lock = async () => JSON.parse(await readFile(join(root, 'mapbard.lock.json'), 'utf8'));
  const previous = (await lock()).lastCompileInputs;
  const hashes = published ? await contents(out) : undefined;
  const story = join(root, 'story.json');
  const next = JSON.parse(await readFile(story, 'utf8'));
  next.scenes[0].title = 'A changed title';
  await writeFile(story, JSON.stringify(next));
  vi.clearAllMocks();
  async function verify() {
    const files = await readdir(root);
    expect(files.filter((f) => f.startsWith('public.') || f.startsWith('.mapbard-'))).toEqual([]);
    if (published) expect(await contents(out)).toEqual(hashes);
    else expect(files).not.toContain('public');
    expect((await lock()).lastCompileInputs).toEqual(previous);
    expect(JSON.parse(await readFile(story, 'utf8'))).toEqual(next);
  }
  return { root, verify };
}
describe('publication transactions with an unused registered model', () => {
  it.each([false, true])(
    'rejects a model edit after renderer staging, record = %s',
    async (record) => {
      const { root, verify } = await setup();
      const panel = join(root, 'assets/panel.glb');
      const replacement = join(fixture, 'panel-meshopt.glb');
      const renderer =
        await vi.importActual<typeof import('@mapbard/renderer')>('@mapbard/renderer');
      vi.mocked(writeCompiledBundle).mockImplementationOnce(async (...args) => {
        const result = await renderer.writeCompiledBundle(...args);
        expect(result.ok).toBe(true);
        await cp(replacement, panel);
        return result;
      });
      const outcome = await build(root, 'public', true, { record });
      expect(outcome.diagnostics[0]).toMatchObject({
        code: 'INPUT_STALE',
        ids: { assetId: 'panel' },
      });
      expect(recordProjectCompilation).not.toHaveBeenCalled();
      expect(await readFile(panel)).toEqual(await readFile(replacement));
      await verify();
    },
  );
  it.each([false, true])(
    'undoes an installed output when recording fails, prior build = %s',
    async (published) => {
      const { root, verify } = await setup(published);
      vi.mocked(recordProjectCompilation).mockImplementationOnce(async () => {
        if (!published) throw Error('Injected write failure');
        return {
          ok: false,
          diagnostics: [
            {
              artifact: 'project',
              code: 'INPUT_STALE',
              message: 'Injected edit',
              severity: 'error',
              ids: {},
              path: ['mapbard.lock.json'],
              remedy: 'Retry.',
            },
          ],
        };
      });
      const result = await build(root, 'public', true);
      expect(result.diagnostics[0]?.message).toContain('Injected');
      expect(recordProjectCompilation).toHaveBeenCalledTimes(1);
      await verify();
    },
  );
  it('does not write or record the lock on read-only checks', async () => {
    const { root } = await setup();
    const lock = join(root, 'mapbard.lock.json');
    const fresh = await build(root, 'public', true, { record: false });
    expect(fresh.result).toBeDefined();
    const before = await readFile(lock);
    expect(
      (await build(root, 'public', true, { record: false, refresh: false })).result,
    ).toBeDefined();
    expect(await readFile(lock)).toEqual(before);
    expect(recordProjectCompilation).not.toHaveBeenCalled();
  });
});
