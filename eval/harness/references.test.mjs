import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  authorDocs,
  candidateReferencesDigest,
  referencePolicy,
  withReference,
  referenceText,
  referencesDigest,
} from './references.mjs';
import { hash } from './inputs.mjs';
import { plan } from './run-ablation.mjs';
import { resolveModel } from './transport.mjs';

const arms = ['C1', 'C2', 'C2.5', 'C3', 'C4'];

test('default references reproduce the frozen P6 bundle and prompt text', () => {
  const docs = { 'guide.md': 'Base' };
  assert.equal(
    referencesDigest,
    '653684ae10acf95661dbf05df74bccdb3eb2b805512cbb4e8343cd824935afe3',
  );
  const outputs = arms.map((arm) => withReference(docs, arm));
  assert.deepEqual(
    outputs,
    arms.map((arm) => withReference(docs, arm, 'v1')),
  );
  // Captured with the pre-v2 formatter, including the inline preamble and file order.
  assert.equal(
    hash(JSON.stringify(outputs)),
    '20fbe02ad8cf7d069c1f6e7d253b3b01216f88801f2b42b336461d89f08dbed4',
  );
});

for (const version of ['v1', 'v2', 'v2.1']) {
  test(`${version} references are task independent and respect arm boundaries`, () => {
    const docs = { 'guide.md': 'Base' };
    const browserLength = referenceText('C1', version).length;
    for (const arm of arms) {
      const output = withReference(docs, arm, version);
      const guide = output['syntax.md'];
      assert.equal(guide, referenceText(arm, version));
      assert(output['guide.md'].endsWith(guide));
      assert(guide.length >= 4000 && guide.length <= 6200);
      if (version === 'v2') assert(Math.abs(guide.length - browserLength) <= browserLength * 0.2);
      assert.doesNotMatch(
        output['guide.md'],
        /potomac|timorion|leeds|oracle|benchmark|traps|\b[CTPM][1-9]\b|--visual|diagnostics|CLAIM_NUMBER|VISUAL_OCCLUSION|DENOMINATOR_ARITHMETIC_MISMATCH/i,
      );
      assert.equal(guide.includes('maplibregl'), arm === 'C1');
      assert.equal(guide.includes('mapbard.json'), arm !== 'C1');
      assert.equal(guide.includes('{{bind:'), !['C1', 'C2'].includes(arm));
    }
    assert.deepEqual(docs, { 'guide.md': 'Base' });
    assert.equal(referenceText('C3', version), referenceText('C2.5', version));
    assert.equal(referenceText('C4', version), referenceText('C2.5', version));
  });
}

test('v2 delivers a shared brief and comparable, arm-specific layout advice', () => {
  assert.notEqual(candidateReferencesDigest, referencesDigest);
  const docs = { 'guide.md': 'Base' };
  const brief = withReference(docs, 'C1', 'v2')['layout-brief.md'];
  for (const phrase of ['1440 × 900', '390 × 844', '35–45%', 'unbranded', 'source credits'])
    assert(brief.includes(phrase));
  assert.match(brief, /distance scale.*both metric and imperial units/);
  assert.doesNotMatch(brief, /mapbard|maplibre|sidecar|\{\{bind:/i);
  const additions = [];
  for (const arm of arms) {
    const output = withReference(docs, arm, 'v2');
    assert.equal(output['layout-brief.md'], brief);
    assert.equal(output['guide.md'].split(brief).length, 2);
    const syntax = output['syntax.md'];
    additions.push(syntax.length - referenceText(arm).length);
    assert.equal(syntax.includes('#map'), arm === 'C1');
    for (const layout of ['sidecar', 'split', 'chapter', 'overlay-cards', 'full-bleed'])
      assert.equal(syntax.includes(layout), arm !== 'C1');
    assert.match(syntax, /bottom sheet/);
    if (arm === 'C1') {
      assert(syntax.includes('new maplibregl.ScaleControl({ unit })'));
      assert(syntax.includes("'metric'") && syntax.includes("'imperial'"));
    } else {
      assert.doesNotMatch(syntax, /ScaleControl/);
      assert.match(syntax, /dock a full-width bottom sheet/);
      assert.match(syntax, /inset phone cards/);
    }
  }
  assert(Math.max(...additions) - Math.min(...additions) <= 50);
  assert.throws(() => withReference(docs, 'C1', 'v3'), /Unknown reference version/);
  assert.throws(() => referenceText('constructor', 'v2'), /Unknown arm/);
});

test('P6 preserves the capacity trial reference and P1–P5 retain original prompts', () => {
  const docs = { 'guide.md': 'Base' };
  for (const arm of arms) {
    const p6 = plan('pilot', 'P6', 'T4', arm, '1');
    assert.deepEqual(p6.model, { ...resolveModel('P5'), transcriptBytes: 98304 });
    assert.equal(p6.cohort, 'pilot-v6');
    assert.equal(p6.contextBytes, 98304);
    assert.equal(p6.referencesDigest, referencesDigest);
    assert.equal(p6.referenceSha256, hash(referenceText(arm)));
    assert.deepEqual(authorDocs(p6.slot, arm, docs), withReference(docs, arm));
    assert.equal(p6.release, undefined);
    assert.equal(p6.referenceVersion, undefined);
    for (const slot of ['P1', 'P2', 'P3', 'P4', 'P5']) {
      const spec = plan('pilot', slot, 'T4', arm, '1');
      assert.equal(spec.model.release, undefined);
      assert.equal(authorDocs(slot, arm, docs), docs);
      assert.deepEqual(referencePolicy(slot, arm, spec.model), {});
      assert.equal(spec.referencesDigest, undefined);
    }
  }
  assert.throws(() => referencePolicy('P6', 'C1', resolveModel('P5')));
  assert.throws(() => referencePolicy('P6', 'C1', resolveModel('P7')));
  assert.throws(() => plan('pilot', 'P8', 'T4', 'C1', '1'));
  assert.throws(() => plan('confirmatory', 'P6', 'T4', 'C1', '1'));
});

test('P7 stays frozen and confirmatory prompts require dual scales on 0.6.2', () => {
  const docs = { 'guide.md': 'Base' };
  for (const slot of ['P7', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10']) {
    const pilot = slot === 'P7';
    for (const arm of arms) {
      if (arm === 'C2.5' && /^M(?:[3-9]|10)$/.test(slot)) continue;
      const spec = plan(pilot ? 'pilot' : 'confirmatory', slot, 'T1', arm, '1');
      assert.equal(spec.cohort, pilot ? 'pilot-v7' : undefined);
      assert.equal(spec.release, pilot ? '0.6.1' : '0.6.2');
      assert.equal(spec.referenceVersion, pilot ? 'v2' : 'v2.1');
      assert.equal(spec.contextBytes, 98304);
      assert.equal(
        spec.referencesDigest,
        pilot
          ? 'd646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4'
          : '9ef2202121846e1a1ce2d2cda481281f14531dc2ed022dc80e021c5d9ebab2ce',
      );
      assert.equal(spec.referenceSha256, hash(referenceText(arm, spec.referenceVersion)));
      assert.deepEqual(
        authorDocs(slot, arm, docs),
        withReference(docs, arm, spec.referenceVersion),
      );
      if (!pilot)
        assert.match(
          authorDocs(slot, arm, docs)['layout-brief.md'],
          /Show a distance scale with both metric and imperial units at both widths/,
        );
    }
  }
  for (const change of [
    { release: '0.6.0' },
    { referenceVersion: 'v1' },
    { transcriptBytes: 27000 },
  ])
    assert.throws(() => referencePolicy('P7', 'C1', { ...resolveModel('P7'), ...change }));
  assert.throws(() => plan('confirmatory', 'P7', 'T1', 'C1', '1'));
  for (const task of ['T2', 'T3', 'T6', 'T9'])
    assert.throws(() => plan('pilot', 'P7', task, 'C1', '1'));
});
