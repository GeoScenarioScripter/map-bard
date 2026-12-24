import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  authorDocs,
  referencePolicy,
  withReference,
  referenceText,
  referencesDigest,
} from './references.mjs';
import { hash } from './inputs.mjs';
import { plan } from './run-ablation.mjs';
import { resolveModel } from './transport.mjs';

test('generic syntax reference is task independent and respects arm boundaries', () => {
  const docs = { 'guide.md': 'Base' };
  assert.match(referencesDigest, /^[a-f0-9]{64}$/);
  for (const arm of ['C1', 'C2', 'C2.5', 'C3', 'C4']) {
    const output = withReference(docs, arm);
    const guide = output['syntax.md'];
    assert(output['guide.md'].endsWith(guide));
    assert(guide.length >= 4000 && guide.length <= 6200);
    assert.doesNotMatch(
      guide,
      /potomac|timorion|leeds|oracle|benchmark|traps|\b[CT][1-9]\b|--visual|diagnostics|CLAIM_NUMBER/i,
    );
    assert.equal(guide.includes('maplibregl'), arm === 'C1');
    assert.equal(guide.includes('mapbard.json'), arm !== 'C1');
    assert.equal(guide.includes('{{bind:'), !['C1', 'C2'].includes(arm));
  }
  assert.deepEqual(docs, { 'guide.md': 'Base' });
  assert.equal(referenceText('C3'), referenceText('C2.5'));
  assert.equal(referenceText('C4'), referenceText('C2.5'));
});

test('only P6 adds the capacity trial reference and transcript policy to every arm', () => {
  const docs = { 'guide.md': 'Base' };
  for (const arm of ['C1', 'C2', 'C2.5', 'C3', 'C4']) {
    const p6 = plan('pilot', 'P6', 'T4', arm, '1');
    assert.deepEqual(p6.model, { ...resolveModel('P5'), transcriptBytes: 98304 });
    assert.equal(p6.cohort, 'pilot-v6');
    assert.equal(p6.contextBytes, 98304);
    assert.equal(p6.referencesDigest, referencesDigest);
    assert.equal(p6.referenceSha256, hash(referenceText(arm)));
    assert.deepEqual(authorDocs(p6.slot, arm, docs), withReference(docs, arm));
    for (const slot of ['P1', 'P2', 'P3', 'P4', 'P5', 'M1']) {
      const spec = plan(slot === 'M1' ? 'confirmatory' : 'pilot', slot, 'T4', arm, '1');
      assert.equal(authorDocs(slot, arm, docs), docs);
      assert.deepEqual(referencePolicy(slot, arm, spec.model), {});
      assert.equal(spec.referencesDigest, undefined);
    }
  }
  assert.throws(() => referencePolicy('P6', 'C1', resolveModel('P5')));
  assert.throws(() => plan('pilot', 'P7', 'T4', 'C1', '1'));
  assert.throws(() => plan('confirmatory', 'P6', 'T4', 'C1', '1'));
});
