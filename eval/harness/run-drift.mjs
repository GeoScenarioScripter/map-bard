import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { probe, runtime, transform } from './broker.mjs';
import { external, inventory, json, repo, save, verifyCorpus, digest } from './inputs.mjs';
import { evaluateOutcome } from './evaluate-outcome.mjs';
import { resolveModel } from './transport.mjs';

export function revise(work, mutation) {
  assert.match(mutation.file, /^data\/[\w.-]+\.geojson$/);
  const path = join(work, 'raw', mutation.file.slice(5));
  const geo = json(path);
  const matches = geo.features.filter((f) => f.id === mutation.featureId);
  assert.equal(matches.length, 1);
  const row = matches[0].properties;
  assert.equal(row[mutation.attribute], mutation.before);
  row[mutation.attribute] = mutation.after;
  save(path, geo);
}

export async function drift(source, destination) {
  const run = json(join(source, 'run.json'));
  assert(
    run.integrity &&
      run.publication &&
      ['submitted', 'time-limit', 'turn-limit'].includes(run.status),
  );
  const { task, arm } = run;
  const { taskDir } = verifyCorpus(task);
  const changes = JSON.parse(
    execFileSync(process.env.MAPBARD_PYTHON ?? 'python', ['-B', 'eval/audit.py', '--changes'], {
      cwd: repo,
      encoding: 'utf8',
    }),
  );
  const root = external(destination);
  const { release } = resolveModel(run.slot);
  assert.equal(run.release, release);
  const dir = runtime(release);
  assert.equal(run.vendor, digest(join(dir, 'vendor.json')));
  assert.equal(run.installed, digest(join(dir, 'installed.json')));
  assert.deepEqual(inventory(join(source, 'final')), run.final);
  mkdirSync(root);
  const work = join(root, 'project');
  const pristine = join(root, 'original');
  const copyInputs = (dest) =>
    cpSync(join(source, 'final'), dest, {
      recursive: true,
      filter: (path) => path !== join(source, 'final', 'derived'),
    });
  copyInputs(pristine);
  copyInputs(work);
  const original = run.final;
  for (const [path, hash] of Object.entries(run.before)) assert.equal(original[path], hash);
  // Reject nondeterministic or incomplete transformations before attributing drift.
  for (const body of run.transforms)
    assert(transform(pristine, body, 30000).ok, 'failed original transform');
  assert.deepEqual(inventory(pristine), original, 'original transforms do not reproduce');
  revise(work, json(join(taskDir, 'mutations.json')));
  const report = {
    task,
    arm,
    phase: run.phase,
    slot: run.slot,
    repeat: run.repeat,
    synthetic: true,
    changed: Object.keys(changes[task]),
  };
  for (const body of run.transforms)
    assert(transform(work, body, 30000).ok, 'failed to replay transformation');
  if (arm !== 'C1') {
    assert.equal(run.lock, digest(join(source, 'terminal/mapbard.lock.json')));
    cpSync(join(source, 'terminal/mapbard.lock.json'), join(work, 'mapbard.lock.json'));
    const stale = probe({ work, arm, target: join(root, 'stale'), operation: 'stale' });
    const codes = stale.calls.flatMap((c) => c.diagnostics.map((d) => d.code));
    report.blocked = !stale.ok;
    report.staleCodes = codes.filter((code) => ['INPUT_STALE', 'COMPUTATION_STALE'].includes(code));
  }
  const target = join(root, 'terminal');
  report.rebuild = probe({ work, arm, target, operation: 'build' }).ok;
  const publication = join(target, 'publication');
  if (existsSync(join(publication, 'index.html'))) {
    const outcome = await evaluateOutcome({ publication, taskDir, changes });
    save(join(root, 'outcome.json'), outcome);
    report.drift = outcome.drift;
  }
  save(join(root, 'drift.json'), report);
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(await drift(...process.argv.slice(2))) + '\n');
}
