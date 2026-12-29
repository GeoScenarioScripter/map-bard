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

// Extend the frozen syntax so the two versions differ only in layout advice.
const candidate = {
  ...guides,
  browser: guides.browser + '\n\n' + guide('v2/browser'),
  manifest: guides.manifest + '\n\n' + guide('v2/manifest'),
  layoutBrief: guide('v2/layout-brief-p7'),
};
const revised = { ...candidate, layoutBrief: guide('v2/layout-brief') };
export const revisedReferencesDigest = hash(JSON.stringify(revised));
export const candidateReferencesDigest = hash(JSON.stringify(candidate));

export function referenceText(arm, version = 'v1') {
  assert(typeof arm === 'string' && Object.hasOwn(modes, arm), 'Unknown arm');
  assert(['v1', 'v2', 'v2.1'].includes(version), 'Unknown reference version');
  if (version === 'v2')
    assert.equal(
      candidateReferencesDigest,
      'd646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4',
      'Candidate reference bundle differs from the development rehearsal',
    );
  if (version === 'v2.1')
    assert.equal(
      revisedReferencesDigest,
      '9ef2202121846e1a1ce2d2cda481281f14531dc2ed022dc80e021c5d9ebab2ce',
      'Revised reference bundle differs from the freeze',
    );
  const bundle = version === 'v2.1' ? revised : version === 'v2' ? candidate : guides;
  return arm === 'C1'
    ? bundle.browser
    : [bundle.manifest, bundle.story, ...(arm === 'C2' ? [] : [bundle.evidence])].join('\n\n');
}

export function withReference(docs, arm, version = 'v1') {
  const reference = referenceText(arm, version);
  const brief = version === 'v2.1' ? revised.layoutBrief : candidate.layoutBrief;
  return {
    ...docs,
    ...(version !== 'v1' ? { 'layout-brief.md': brief } : {}),
    'syntax.md': reference,
    'guide.md':
      docs['guide.md'] +
      (version !== 'v1' ? '\n\n' + brief + '\n' : '') +
      '\nThe following offline syntax reference is also available as syntax.md. Only the listed broker tools are available. External commands mentioned in documentation cannot be run.\n' +
      reference,
  };
}

const usesLayoutBrief = (slot) => slot === 'P7' || /^M(?:[1-9]|10)$/.test(slot);

export function referencePolicy(slot, arm, model) {
  const v2 = usesLayoutBrief(slot);
  if (!v2 && slot !== 'P6') return {};
  assert.equal(model.transcriptBytes, 98304);
  if (v2) {
    assert.equal(model.release, slot === 'P7' ? '0.6.1' : '0.6.2');
    assert.equal(model.referenceVersion, slot === 'P7' ? 'v2' : 'v2.1');
    return {
      ...(slot === 'P7' && { cohort: 'pilot-v7' }),
      release: model.release,
      referenceVersion: model.referenceVersion,
      contextBytes: model.transcriptBytes,
      referencesDigest: slot === 'P7' ? candidateReferencesDigest : revisedReferencesDigest,
      referenceSha256: hash(referenceText(arm, model.referenceVersion)),
    };
  }
  // Archived P6 records predate the release and reference version fields.
  assert.equal(model.release, undefined);
  assert.equal(model.referenceVersion, undefined);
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
  if (usesLayoutBrief(slot)) return withReference(docs, arm, slot === 'P7' ? 'v2' : 'v2.1');
  return slot === 'P6' ? withReference(docs, arm) : docs;
}
