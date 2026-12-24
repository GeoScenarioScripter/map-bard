import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AuditScorecardSchema, CalculationResultSchema, type Diagnostic } from '@mapbard/schema';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { run, readPublishedStory } from './index.js';

let scratch: string;
let root: string;
beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'mapbard-m3-'));
  root = join(scratch, 'story');
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(scratch, { recursive: true, force: true });
});

async function cli(...args: string[]) {
  const output = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  try {
    const code = await run(['node', 'mapbard', '--project', root, '--json', ...args]);
    const response = JSON.parse(String(output.mock.calls[0]?.[0])) as {
      result: unknown;
      diagnostics: Diagnostic[];
    };
    return { code, ...response, codes: response.diagnostics.map((d) => d.code) };
  } finally {
    output.mockRestore();
  }
}
const read = async (file: string) => JSON.parse(await readFile(join(root, file), 'utf8'));
const save = (file: string, data: unknown) => writeFile(join(root, file), JSON.stringify(data));
const init = async () => expect((await cli('init', root, '--format', '0.3.0')).code).toBe(0);
async function add(polygon = false) {
  const data = join(scratch, 'samples.geojson');
  await writeFile(
    data,
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'one',
          properties: { depth: 3, total: 4 },
          geometry: polygon
            ? {
                type: 'Polygon',
                coordinates: [
                  [
                    [0, 0],
                    [0, 1],
                    [1, 1],
                    [1, 0],
                    [0, 0],
                  ],
                ],
              }
            : { type: 'Point', coordinates: [0, 0] },
        },
      ],
    }),
  );
  expect(await cli('add', data, '--attribution', 'Synthetic fixture')).toMatchObject({
    code: 0,
    result: { added: ['samples'] },
  });
  const manifest = await read('mapbard.json');
  const attributes = manifest.resources.data[0].attributes;
  for (const attribute of attributes)
    Object.assign(attribute, { unit: 'm', level: 'ratio', role: 'quantity' });
  if (polygon)
    attributes.find((a: { name: string }) => a.name === 'depth').denominator = {
      sourceId: 'samples',
      attribute: 'total',
      unit: 'm',
    };
  await save('mapbard.json', manifest);
}

it('opts in to 0.3, registers, verifies, explains and publishes an own-key binding', async () => {
  await init();
  expect(JSON.stringify((await cli('schema', 'story.json')).result)).toContain('"calculations"');
  expect(
    JSON.stringify((await cli('schema', 'story.json', '--format', '0.2.0')).result),
  ).not.toContain('"calculations"');
  expect(JSON.stringify((await cli('schema', 'mapbard.json')).result)).toContain('"additive"');
  await add();
  const story = await read('story.json');
  story.calculations = ['__proto__', 'unused'].map((id) => ({
    id,
    op: 'value',
    sourceId: 'samples',
    featureId: 'one',
    attribute: 'depth',
  }));
  story.scenes[0].title = 'Depth {{bind:__proto__}}';
  story.scenes[0].narration = 'Depth {{bind:__proto__|precision=2}}';
  await save('story.json', story);
  expect(await cli('lock')).toMatchObject({ code: 0, result: { calculations: 2 } });
  expect(await cli('inspect', 'samples')).toMatchObject({ code: 0, result: [{ id: 'samples' }] });
  const claim = CalculationResultSchema.parse((await cli('explain', '__proto__')).result);
  expect(claim).toMatchObject({
    value: 3,
    unit: 'm',
    inputs: [{ sha256: expect.stringMatching(/^sha256:[a-f0-9]{64}$/) }],
  });
  expect((await cli('explain', 'constructor')).codes).toContain('BINDING_UNRESOLVED');
  expect((await cli('check', '--mode', 'schema-only')).codes).toEqual(['CAPABILITY_UNSUPPORTED']);
  expect((await cli('check', '--mode', 'evidence-only')).code).toBe(0);
  const audit = await cli('audit');
  expect(AuditScorecardSchema.parse(audit.result)).toMatchObject({
    mode: 'full',
    bindings: 2,
    calculations: 2,
    boundCalculations: 1,
    visual: 'not-run',
  });
  expect(await cli('build', '--offline')).toMatchObject({
    code: 0,
    result: { files: expect.arrayContaining([expect.stringMatching(/tier-evidence\.js$/)]) },
  });
  const publication = join(root, 'out');
  expect((await readPublishedStory(publication)).evidenceSpans).toHaveLength(2);
  expect((await read('mapbard.lock.json')).lastCompileInputs).toBeDefined();
  const lock = await read('mapbard.lock.json');
  lock.calculations.__proto__.value = 99;
  await save('mapbard.lock.json', lock);
  expect((await cli('explain', '__proto__')).codes).toContain('COMPUTATION_STALE');
  const failed = await cli('audit', '--visual');
  expect(failed.code).toBe(1);
  expect(AuditScorecardSchema.parse(failed.result)).toMatchObject({
    calculations: 2,
    bindings: 0,
    visual: 'not-run',
    diagnostics: [{ code: 'COMPUTATION_STALE' }],
  });
});

it('separates structural, evidence, critic and browser checks', async () => {
  await init();
  const story = await read('story.json');
  const scene = story.scenes[0];
  async function edit(narration: string) {
    scene.narration = narration;
    await save('story.json', story);
    expect((await cli('lock')).code).toBe(0);
  }
  await edit('Depth 77 m');
  expect((await cli('check', '--mode', 'schema-only')).code).toBe(0);
  expect((await cli('check', '--mode', 'evidence-only')).codes).toContain(
    'CLAIM_NUMBER_CONTRADICTED',
  );
  expect((await cli('audit')).code).toBe(1);
  scene.scenario = { mechanism: 'causal' };
  await edit('Depth changed');
  expect((await cli('check', '--mode', 'evidence-only')).codes).toEqual([]);
  expect((await cli('check', '--mode', 'static')).codes).toContain('QUALIFICATION_OMITTED');
  expect((await cli('check')).codes).toEqual((await cli('check', '--mode', 'full')).codes);
  for (const mode of ['schema-only', 'evidence-only', 'static'])
    expect((await cli('check', '--mode', mode, '--visual')).code).toBe(2);
  expect((await cli('check', '--mode', 'unknown')).code).toBe(2);
  vi.stubEnv('MAPBARD_CHROME_PATH', join(root, 'missing.exe'));
  const failed = await cli('audit', '--visual');
  expect(failed.code).toBe(1);
  expect(failed.codes).toContain('VISUAL_BROWSER_MISSING');
  expect(AuditScorecardSchema.parse(failed.result).visual).toBe('failed');
  await edit('Depth {{bind:missing}}');
  expect((await cli('check', '--mode', 'schema-only')).codes).toEqual(['CAPABILITY_UNSUPPORTED']);
  expect((await cli('check', '--mode', 'evidence-only')).codes).toContain('BINDING_UNRESOLVED');
  scene.layers = [{ id: 'ref', sourceId: 'missing', technique: 'point' }];
  await edit('Depth');
  expect((await cli('check', '--mode', 'schema-only')).codes).toContain('REFERENCE_MISSING');
});

it('prevents publication on a static normalization error', async () => {
  await init();
  await add(true);
  const story = await read('story.json');
  story.scenes[0].layers = [
    {
      id: 'regions',
      sourceId: 'samples',
      technique: 'choropleth',
      encode: { attribute: 'depth', visualVariable: 'color' },
      classification: { method: 'equal-interval', classes: 2 },
    },
  ];
  await save('story.json', story);
  expect((await cli('lock')).diagnostics).toEqual([]);
  expect((await cli('check', '--mode', 'evidence-only')).code).toBe(0);
  const result = await cli('build');
  expect(result.codes).toContain('DENOMINATOR_ARITHMETIC_MISMATCH');
  expect(result.code).toBe(1);
  await expect(stat(join(root, 'out'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('keeps init compatible and copy-migrates 0.2 projects', async () => {
  await cli('init', root);
  const destination = join(scratch, 'new');
  expect((await cli('migrate', root, destination, '--to', '0.2.0')).codes).toContain(
    'VERSION_UNSUPPORTED',
  );
  expect(await cli('migrate', root, destination, '--to', '0.3.0')).toMatchObject({
    code: 0,
    result: { from: '0.2.0', to: '0.3.0' },
  });
  expect((await read('story.json')).formatVersion).toBe('0.2.0');
  root = destination;
  expect((await read('mapbard.lock.json')).lockVersion).toBe('0.3.0');
  expect((await cli('check')).code).toBe(0);
});

it('refuses JavaScript in a quoted payload', async () => {
  await writeFile(
    join(scratch, 'compiled-data.js'),
    'window.MAPBARD_COMPILED = JSON.parse(JSON.stringify({story:{}}));',
  );
  await expect(readPublishedStory(scratch)).rejects.toThrow();
});
