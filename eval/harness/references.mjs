import assert from 'node:assert/strict';
import { join } from 'node:path';
import { modes } from './broker.mjs';
import { hash, here, read } from './inputs.mjs';

// The same kit is offered for every task. Retain the exact text for offline replay.
function guide(name) {
  return read(join(here, 'reference', name + '.md'))
    .replaceAll('\r\n', '\n')
    .trim();
}
const guides = Object.fromEntries(
  ['browser', 'manifest', 'story', 'evidence'].map((name) => [name, guide(name)]),
);
export const referencesDigest = hash(JSON.stringify(guides));

// Development only. Extend the frozen syntax so the two versions differ only in layout advice.
const candidate = {
  ...guides,
  browser: guides.browser + '\n\n' + guide('v2/browser'),
  manifest: guides.manifest + '\n\n' + guide('v2/manifest'),
  layoutBrief: guide('v2/layout-brief'),
};
export const candidateReferencesDigest = hash(JSON.stringify(candidate));

export function referenceText(arm, version = 'v1') {
  assert(typeof arm === 'string' && Object.hasOwn(modes, arm), 'Unknown arm');
  assert(version === 'v1' || version === 'v2', 'Unknown reference version');
  if (version === 'v2')
    assert.equal(
      candidateReferencesDigest,
      'd646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4',
      'Candidate reference bundle differs from the development rehearsal',
    );
  const bundle = version === 'v2' ? candidate : guides;
  return arm === 'C1'
    ? bundle.browser
    : [bundle.manifest, bundle.story, ...(arm === 'C2' ? [] : [bundle.evidence])].join('\n\n');
}

export function withReference(docs, arm, version = 'v1') {
  const reference = referenceText(arm, version);
  return {
    ...docs,
    ...(version === 'v2' ? { 'layout-brief.md': candidate.layoutBrief } : {}),
    'syntax.md': reference,
    'guide.md':
      docs['guide.md'] +
      (version === 'v2' ? '\n\n' + candidate.layoutBrief + '\n' : '') +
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
