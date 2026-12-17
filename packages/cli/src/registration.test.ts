import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
  rename,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { add } from './operations.js';
import * as core from '@mapbard/core';

vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  return { ...fs, rename: vi.fn(fs.rename) };
});
vi.mock('@mapbard/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mapbard/core')>();
  return { ...actual, prepareResourceRegistration: vi.fn(actual.prepareResourceRegistration) };
});

const runFile = promisify(execFile);
const fixture = resolve('../../fixtures/v3-foundation');
const panel = join(fixture, 'panel.glb');
const credit = [
  '--attribution',
  'Synthetic panel',
  '--license',
  'CC0-1.0',
  '--url',
  'https://example.org/panel',
];
const scratch: string[] = [];
const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'));
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'mb-add-'));
  scratch.push(root);
  await cp(join(fixture, 'project'), root, { recursive: true });
  return root;
}
afterEach(async () => {
  vi.clearAllMocks();
  for (const path of scratch.splice(0)) await rm(path, { force: true, recursive: true });
});
async function cli(root: string, ...args: string[]) {
  const command = [resolve('dist/bin.js'), '--json', '--project', root, ...args];
  try {
    const { stdout } = await runFile(process.execPath, command);
    return { code: 0, ...JSON.parse(stdout) };
  } catch (error) {
    const failed = error as { code: number; stdout: string };
    return { code: failed.code, ...JSON.parse(failed.stdout) };
  }
}
const register = (root: string, source = panel) =>
  add(
    root,
    [source],
    'panel',
    'Synthetic panel',
    undefined,
    'CC0-1.0',
    'https://example.org/panel',
  );
async function snapshot(root: string) {
  return Promise.all(
    ['mapbard.json', 'mapbard.lock.json'].map((file) =>
      readFile(join(root, file)).catch(() => undefined),
    ),
  );
}

describe('model registration', () => {
  it('shares hand-edited credit diagnostics with add even when the entire attribution is missing', async () => {
    const root = await setup();
    const path = join(root, 'mapbard.json');
    const manifest = await json(path);
    manifest.resources.models = [
      { id: 'panel', kind: 'glb', path: 'assets/panel.glb', extra: true },
    ];
    await writeFile(path, JSON.stringify(manifest));
    const before = await snapshot(root);
    for (const args of [['add', panel, ...credit], ['lock'], ['check']]) {
      const response = await cli(root, ...args);
      expect(response.code).toBe(1);
      expect(response.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'ASSET_LICENSE_MISSING',
            path: ['resources', 'models', 0, 'attribution', 'license'],
            ids: { assetId: 'panel' },
          }),
          expect.objectContaining({ code: 'FIELD_UNKNOWN' }),
        ]),
      );
    }
    expect(await snapshot(root)).toEqual(before);
  });

  it('reports a per-file budget warning once through refresh, load and compile', async () => {
    const root = await setup();
    const source = join(root, 'big.glb');
    // Extend BIN without changing any accessor. No real geometry needs allocating.
    const bytes = await readFile(panel);
    const offset = 20 + bytes.readUInt32LE(12);
    const doc = JSON.parse(bytes.toString('utf8', 20, offset));
    const bin = Buffer.alloc(2 ** 21);
    bytes.copy(bin, 0, offset + 8);
    doc.buffers[0].byteLength = bin.length;
    const raw = Buffer.from(JSON.stringify(doc));
    const padded = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)]);
    const out = Buffer.concat([
      bytes.subarray(0, 20),
      padded,
      bytes.subarray(offset, offset + 8),
      bin,
    ]);
    out.writeUInt32LE(out.length, 8);
    out.writeUInt32LE(padded.length, 12);
    out.writeUInt32LE(bin.length, 20 + padded.length);
    await writeFile(source, out);
    for (const args of [['add', source, ...credit], ['check'], ['build', '--offline']]) {
      const response = await cli(root, ...args);
      expect(response.code).toBe(0);
      expect(
        response.diagnostics.filter((d: { code: string }) => d.code === 'ASSET_BUDGET_EXCEEDED'),
      ).toMatchObject([{ ids: { assetId: 'big' }, severity: 'warning' }]);
    }
  });
  it('registers and locks an unused model, only emits its payload and credits when drawn', async () => {
    const root = await setup();
    const lockPath = join(root, 'mapbard.lock.json');
    const before = await json(lockPath);
    const added = await cli(root, 'add', panel, '--id', 'panel', ...credit);
    expect(added).toMatchObject({ code: 0, result: { added: ['panel'] }, diagnostics: [] });
    const lock = await json(lockPath);
    const model = await json(join(fixture, 'panel.json'));
    expect(lock.modelProfiles).toEqual({ panel: model.profile });
    expect(lock.inputs.resources).toContainEqual({ id: 'panel', sha256: model.sha256 });
    const fresh = await snapshot(root);
    expect(await cli(root, 'lock')).toMatchObject({
      code: 0,
      result: {
        revision: before.revision + 1,
        resources: before.inputs.resources.length + 1,
        profiles: Object.keys(before.profiles).length,
      },
    });
    expect(await snapshot(root)).toEqual(fresh);
    expect((await cli(root, 'inspect')).result).toHaveLength(Object.keys(before.profiles).length);
    expect((await cli(root, 'check')).code).toBe(0);
    const result = await cli(root, 'build', '--offline', '--out', 'public');
    expect(result).toMatchObject({ code: 0, result: { verification: { requiredNetwork: [] } } });
    expect(JSON.stringify(result)).not.toMatch(/tier-three|compiled-models|base64|Synthetic panel/);
    const html = await readFile(join(root, 'public/index.html'), 'utf8');
    expect(html).not.toMatch(/tier-three|compiled-models|Synthetic panel/);
    expect((await json(lockPath)).lastCompileInputs).toEqual(lock.inputs);
    await cp(join(fixture, 'story-models.json'), join(root, 'story.json'));
    const drawn = await cli(root, 'build', '--offline', '--out', 'public');
    expect(drawn.code).toBe(0);
    const publication = await readFile(join(root, 'public/index.html'), 'utf8');
    expect(publication).toContain('vendor/tier-three.js');
    expect(publication).toContain('compiled-models.js');
    expect(publication.split('Synthetic panel')).toHaveLength(2);
    const refreshed = await json(lockPath);
    expect(refreshed.lastCompileInputs).toEqual(refreshed.inputs);
    expect(refreshed.inputs).not.toEqual(lock.inputs);
  });

  it('rejects bad credits or options before copying and accepts case-insensitive GLB files in mixed batches', async () => {
    const root = await setup();
    const source = join(root, 'Example.GLB');
    await cp(panel, source);
    const before = await snapshot(root);
    const noLicense = await cli(
      root,
      'add',
      source,
      '--attribution',
      'Example',
      '--url',
      credit[5]!,
    );
    expect(noLicense).toMatchObject({
      code: 1,
      result: { added: [] },
      diagnostics: [{ code: 'ASSET_LICENSE_MISSING', ids: { assetId: 'example' } }],
    });
    expect(
      (await add(root, [source], undefined, 'Example', undefined, 'MIT', credit[5])).diagnostics[0]
        ?.code,
    ).toBe('CAPABILITY_UNSUPPORTED');
    expect(
      (await add(root, [source], undefined, 'Example', 'id', 'CC0-1.0', credit[5])).diagnostics[0]
        ?.code,
    ).toBe('VALUE_INVALID');
    expect(await cli(root, 'add', 'file.csv', '--license', 'CC0-1.0')).toMatchObject({
      code: 2,
      diagnostics: [{ code: 'VALUE_INVALID', path: ['--license'] }],
    });
    expect(await cli(root, 'add', 'file.csv', '--url', credit[5]!)).toMatchObject({
      code: 2,
      diagnostics: [{ code: 'VALUE_INVALID', path: ['--url'] }],
    });
    expect(await snapshot(root)).toEqual(before);
    expect(await readdir(root)).not.toContain('assets');
    const csv = join(root, 'rows.csv');
    const broken = join(root, 'broken.glb');
    await writeFile(csv, 'id,rate,lon,lat\na,2,0,0\n');
    await writeFile(broken, 'bad');
    const mixed = await cli(root, 'add', source, broken, csv, ...credit);
    expect(mixed).toMatchObject({ code: 1, result: { added: ['example', 'rows'] } });
    const { resources } = await json(join(root, 'mapbard.json'));
    expect(resources.models[0]).toMatchObject({
      id: 'example',
      path: 'assets/Example.GLB',
      attribution: { license: 'CC0-1.0' },
    });
    expect(resources.data.at(-1).attribution).toEqual({ label: 'Synthetic panel' });
    expect(await readdir(join(root, 'assets'))).toEqual(['Example.GLB']);
    expect((await add(root, [panel], 'example')).diagnostics[0]?.code).toBe('ID_DUPLICATE');
  });

  it('rejects a linked destination, avoids overwriting an existing copy and registers it in place', async () => {
    const root = await setup();
    const dest = join(root, 'assets');
    await symlink(join(root, 'data'), dest, 'junction');
    expect((await register(root)).diagnostics[0]?.code).toBe('ASSET_PATH_INVALID');
    await rm(dest);
    await mkdir(dest);
    const file = join(dest, 'panel.glb');
    await cp(panel, file);
    expect((await register(root)).diagnostics[0]?.code).toBe('ASSET_COLLISION');
    expect((await register(root, file)).diagnostics).toEqual([]);
    expect(await readFile(file)).toEqual(await readFile(panel));
  });

  it('rolls back copies if validation fails after copying, preserving an absent lock', async () => {
    const root = await setup();
    await rm(join(root, 'mapbard.lock.json'));
    const before = await snapshot(root);
    vi.mocked(core.prepareResourceRegistration).mockImplementationOnce(async () => {
      await readFile(join(root, 'assets/panel.glb'));
      throw Error('Injected validation failure');
    });
    expect((await register(root)).diagnostics[0]?.message).toContain('Injected');
    expect(await snapshot(root)).toEqual(before);
    expect(await readdir(root)).not.toContain('assets');
  });
  it.each([false, true])(
    'restores the original manifest on failed lock replacement, in place = %s',
    async (inPlace) => {
      const root = await setup();
      const source = inPlace ? join(root, 'assets/panel.glb') : panel;
      if (inPlace) await cp(panel, source);
      const before = await snapshot(root);
      const original = (
        await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
      ).rename;
      vi.mocked(rename).mockImplementation(async (from, to) => {
        if (to === join(root, 'mapbard.lock.json')) throw Error('Injected lock rename');
        return original(from, to);
      });
      const result = await register(root, source);
      expect(result.result).toEqual({ added: [] });
      expect(result.diagnostics[0]?.message).toContain('Injected lock rename');
      expect(await snapshot(root)).toEqual(before);
      expect((await readdir(root)).some((name) => name.startsWith('.mapbard-add-'))).toBe(false);
      if (inPlace) expect(await readFile(source)).toEqual(await readFile(panel));
      else expect(await readdir(root)).not.toContain('assets');
    },
  );
});
