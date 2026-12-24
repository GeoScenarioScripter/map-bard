// One engineering measurement on unrelated synthetic inputs. Never a matrix cell.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { author } from './author.mjs';
import { instructions, kit, probe, runtime } from './broker.mjs';
import { delegated } from './delegated.mjs';
import { image } from './docker.mjs';
import { digest, external, inventory, repo, save } from './inputs.mjs';
import { referencesDigest, withReference } from './references.mjs';
import { decode, resolveModel } from './transport.mjs';
import { windowMessages } from './window.mjs';

export function trialInputs(work) {
  const source = join(repo, 'fixtures/v3-foundation/project');
  mkdirSync(work);
  mkdirSync(join(work, 'raw'));
  for (const f of ['first.geojson', 'second.geojson'])
    cpSync(join(source, f), join(work, 'raw', f));
  writeFileSync(
    join(work, 'intent.md'),
    'Show both observation periods on a pair of maps using a common scale. Tell readers how each site changed from first to second, including the signed changes, and make those measurements inspectable. Explain what the observations can establish.',
  );
  writeFileSync(
    join(work, 'quality-brief.md'),
    'These are synthetic observations. Credit Synthetic test data. Each reading is a ratio-scale quantity measured in units. Use the feature IDs as site names. Publish offline for phone and desktop. Check your work before submission.',
  );
  return inventory(work);
}

export function usage(turns) {
  const replies = turns.filter(
    (t) => Number.isInteger(t.inputTokens) && Number.isInteger(t.outputTokens),
  );
  const total = (key) => replies.reduce((sum, t) => sum + t[key], 0);
  return {
    attempts: turns.length,
    unmetered: turns.length - replies.length,
    reportedInput: total('inputTokens'),
    cachedInput: total('cachedTokens'),
    uncachedInput: total('inputTokens') - total('cachedTokens'),
    reportedOutput: total('outputTokens'),
    truncatedRequests: replies.filter((t) => t.truncatedPairs > 0).length,
    usd: null,
  };
}

async function measure(destination) {
  const slot = 'P5';
  assert.equal(process.env.MAPBARD_DELEGATED_SLOT, slot);
  const dir = runtime();
  const root = external(destination);
  mkdirSync(root);
  const work = join(root, 'project');
  const arm = 'C2.5';
  const before = trialInputs(work);
  const docs = withReference(kit(arm, dir, work), arm);
  const messages = instructions(work, docs);
  save(join(root, 'prompt.json'), { messages, docs });
  const model = resolveModel(slot);
  const report = {
    phase: 'capacity-only',
    slot,
    model,
    image,
    arm,
    before,
    referencesDigest,
    contextBytes: 98304,
    installed: digest(join(dir, 'installed.json')),
    vendor: digest(join(dir, 'vendor.json')),
    turns: [],
    transforms: [],
    inputTokens: 0,
    outputTokens: 0,
    usd: null,
    status: 'running',
  };
  const record = () => save(join(root, 'run.json'), report);
  record();
  try {
    await author({
      report,
      work,
      arm,
      docs,
      messages,
      root,
      record,
      infer: async ({ messages, signal }) => {
        const { kept, truncatedPairs } = windowMessages(messages, report.contextBytes);
        return { ...decode(slot, await delegated(model, kept, signal)), truncatedPairs };
      },
    });
    for (const [file, sha] of Object.entries(before)) assert.equal(digest(join(work, file)), sha);
    const built = probe({ work, arm, target: join(root, 'terminal'), operation: 'build' });
    report.build = built.ok;
  } catch (error) {
    report.status = 'harness-fault';
    report.error = error.message;
    throw error;
  } finally {
    record();
    process.stdout.write(
      JSON.stringify({
        status: report.status,
        build: report.build,
        authorMs: report.authorMs,
        ...usage(report.turns),
        recordSha256: digest(join(root, 'run.json')),
      }) + '\n',
    );
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await measure(process.argv[2]);
