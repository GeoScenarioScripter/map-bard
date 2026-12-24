import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withReference, referenceText, referencesDigest } from './references.mjs';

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
