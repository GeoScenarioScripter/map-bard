import assert from 'node:assert/strict';
import { join } from 'node:path';
import { hash, here, read } from './inputs.mjs';

// The same kit is offered for every task. Retain the exact text for offline replay.
const guides = Object.fromEntries(
  ['browser', 'manifest', 'story', 'evidence'].map((name) => [
    name,
    read(join(here, 'reference', name + '.md'))
      .replaceAll('\r\n', '\n')
      .trim(),
  ]),
);
export const referencesDigest = hash(JSON.stringify(guides));
export function referenceText(arm) {
  return arm === 'C1'
    ? guides.browser
    : [guides.manifest, guides.story, ...(arm === 'C2' ? [] : [guides.evidence])].join('\n\n');
}

export function withReference(docs, arm) {
  const reference = referenceText(arm);
  return {
    ...docs,
    'syntax.md': reference,
    'guide.md':
      docs['guide.md'] +
      '\nThe following offline syntax reference is also available as syntax.md. Only the listed broker tools are available. External commands mentioned in documentation cannot be run.\n' +
      reference,
  };
}

// P6 alone applies the capacity trial settings to qualification and every cell.
export function referencePolicy(slot, arm, model) {
  if (slot !== 'P6') return {};
  assert.equal(model.transcriptBytes, 98304);
  assert.equal(
    referencesDigest,
    '653684ae10acf95661dbf05df74bccdb3eb2b805512cbb4e8343cd824935afe3',
    'P6 reference bundle differs from the reviewed protocol',
  );
  return {
    cohort: 'pilot-v6',
    contextBytes: model.transcriptBytes,
    referencesDigest,
    referenceSha256: hash(referenceText(arm)),
  };
}

export function authorDocs(slot, arm, docs) {
  return slot === 'P6' ? withReference(docs, arm) : docs;
}
