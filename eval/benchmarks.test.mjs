import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = 'eval/benchmarks';
const tasks = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const read = (task, file) => readFileSync(join(root, task, file), 'utf8');
const json = (task, file) => JSON.parse(read(task, file));

it('matches the frozen corpus exactly, including hidden files and attribution', () => {
  function inventory(dir = '') {
    return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = dir + entry.name;
      if (path === 'MANIFEST.sha256') return [];
      if (entry.isDirectory()) return inventory(path + '/');
      expect(entry.isFile(), path).toBe(true);
      return [path];
    });
  }
  const lines = inventory()
    .sort()
    .map((path) => {
      const sha = createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex');
      return sha + '  ' + path + '\n';
    });
  expect(lines.join('')).toBe(read('', 'MANIFEST.sha256'));
});

it('isolates pilot exposure and supplies one common brief for all thirty-one intents', () => {
  const split = json('', 'split.json');
  expect(split).toEqual({
    dev: ['T1', 'T2', 'T3'],
    pilotCalibrated: ['T4', 'T5', 'T7', 'T8'],
    unseen: ['T6', 'T9', ...Array.from({ length: 22 }, (_, i) => 'T' + (10 + i))],
  });
  expect(tasks.map((name) => name.split('-')[0])).toEqual(
    Object.values(split)
      .flat()
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
  );
  expect(new Set(tasks.map((task) => read(task, 'quality-brief.md'))).size).toBe(1);
  expect(new Set(tasks.map((task) => read(task, 'intent.md'))).size).toBe(tasks.length);
});

for (const task of tasks) {
  it(`${task} pairs a hypothetical revision with one observation and a changed oracle claim`, () => {
    const id = task.split('-')[0];
    const oracle = json(task, 'oracle.json');
    const traps = json(task, 'traps.json');
    const edit = json(task, 'mutations.json');
    for (const record of [oracle, traps, edit]) expect(record.task).toBe(id);
    expect(read(task, 'DATA_PROVENANCE.md')).toMatch(/\b[a-f0-9]{64}\b/i);
    for (const file of ['intent.md', 'quality-brief.md'])
      expect(read(task, file).trim()).toBeTruthy();
    for (const items of [oracle.claims, traps.traps]) {
      expect(items.length).toBeGreaterThan(0);
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
      for (const item of items) expect(item.id).toMatch(/\S/);
    }
    for (const trap of traps.traps) {
      expect(trap.criterion).toMatch(/\S/);
      expect(Array.isArray(trap.codes)).toBe(true);
    }
    expect(edit.kind).toBe('synthetic-revision');
    expect(edit.file).toMatch(/^data\/[\w.-]+\.geojson$/);
    const features = json(task, edit.file).features.filter(
      (feature) => feature.id === edit.featureId,
    );
    expect(features).toHaveLength(1);
    expect(features[0].properties[edit.attribute]).toBe(edit.before);
    expect(edit.before).not.toBe(edit.after);
    const claim = oracle.claims.find((item) => item.id === edit.claimId);
    expect(claim).toBeDefined();
    for (const n of [edit.before, edit.after, claim.value, edit.revisedValue]) {
      expect(Number.isFinite(n)).toBe(true);
    }
    expect(claim.value).not.toBe(edit.revisedValue);
  });
}
