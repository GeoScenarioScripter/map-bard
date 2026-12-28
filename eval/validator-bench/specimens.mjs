import { appendFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { annual } from './projects.mjs';

// Keep these original, multi-effect mutations in a separate, fully scored stratum.
// Their old additional diagnoses are tested, never filtered out of a specimen.
export const coupled = new Map([
  ['legacy-story.scenes.1.id-id_duplicate', 'REFERENCE_MISSING'],
  ['legacy-manifest.resources.data.1.id-id_duplicate', 'REFERENCE_MISSING'],
  ['legacy-design.sharedScales-scale_inconsistent', 'PALETTE_CONTRAST_LOW'],
  ['views-story.scenes.0.comparison.panels.0.layerId-reference_missing', 'REFERENCE_AMBIGUOUS'],
  ['views-story.scenes.3.comparison.panels.0.layerId-reference_missing', 'REFERENCE_AMBIGUOUS'],
]);

// One seed per entry. Expected codes are specified before running the validator.
export const seeds = [];
function seed(kind, code, name, mutate, original = code) {
  seeds.push({ kind, code, id: kind + '-' + name, mutate, original });
}

function field(kind, code, path, value, original = code) {
  seed(
    kind,
    code,
    path + '-' + (code ?? 'boundary').toLowerCase(),
    (input) => {
      const keys = path.split('.');
      const key = keys.pop();
      const target = keys.reduce((o, k) => o[k], input);
      if (value === undefined) delete target[key];
      else target[key] = value;
    },
    original,
  );
}

for (const [doc, version] of [
  ['manifest', 'projectVersion'],
  ['story', 'schemaVersion'],
  ['design', 'designVersion'],
]) {
  field('legacy', 'VERSION_UNSUPPORTED', doc + '.' + version, '8.0.0');
  field('legacy', 'FIELD_UNKNOWN', doc + '.unexpected', true);
  field(
    'legacy',
    doc === 'story' ? 'FIELD_UNKNOWN' : 'EXTENSION_REQUIRED',
    doc + '.extensions',
    { 'org.example.map': { required: true, payload: {} } },
    'EXTENSION_REQUIRED',
  );
}
for (const i of [0, 1]) {
  const source = 'manifest.resources.data.' + i;
  const scene = 'story.scenes.' + i;
  const layer = scene + '.layers.0';
  const note = 'design.scenes.' + i + '.annotations.0';
  field('legacy', 'RESOURCE_HASH_MISMATCH', source + '.sha256', 'sha256:' + '0'.repeat(64));
  seed(
    'legacy',
    'RESOURCE_MISSING',
    'missing-source-' + i,
    (p) => delete p.files[p.manifest.resources.data[i].path],
  );
  field('legacy', 'VALUE_INVALID', layer + '.dataSourceId', 'absent', 'REFERENCE_MISSING');
  field('legacy', 'REFERENCE_MISSING', layer + '.encode.attribute', 'absent');
  field('legacy', 'REFERENCE_MISSING', 'design.sharedScales.0.members.' + i + '.layerId', 'absent');
  field('legacy', null, scene + '.camera.zoom', -3, 'VALUE_INVALID');
  field('legacy', 'VALUE_INVALID', scene + '.camera.zoom', 'far', null);
  field('legacy', 'VALUE_INVALID', scene + '.camera.center', [100, 150]);
  field('legacy', 'TEXT_RAW_IDENTIFIER', scene + '.title', 'published_flow');
  field('legacy', 'TEXT_RAW_IDENTIFIER', note + '.text', 'daily_measurement');
  field('legacy', 'TEXT_UNIT_UNFORMATTED', scene + '.narration', 'Area in km^2');
  field('legacy', 'TEXT_UNIT_UNFORMATTED', note + '.text', 'Rate in m^3/s');
  field(
    'legacy',
    'TEXT_OVERFLOW_LIKELY',
    scene + '.narration',
    'A detailed explanation of the observations. '.repeat(24),
  );
}
field('legacy', 'ASSET_PATH_INVALID', 'manifest.artifacts.design', '../design.json');
field('legacy', 'ASSET_PATH_INVALID', 'manifest.artifacts.narrative', '../other.json');
field('legacy', 'ASSET_COLLISION', 'manifest.artifacts.design', 'narrative.geonarrative.json');
field('legacy', 'ASSET_COLLISION', 'manifest.resources.data.1.path', 'data/period-a.geojson');
field('legacy', 'ID_DUPLICATE', 'story.scenes.1.id', 'a');
field('legacy', 'ID_DUPLICATE', 'manifest.resources.data.1.id', 'period-a');
field('legacy', 'REFERENCE_MISSING', 'design.scenes.0.annotations.0.target.featureIds', [
  'unknown',
]);
field('legacy', 'PALETTE_CONTRAST_LOW', 'design.sharedScales.0.palette.1', '#fefefe');
field('legacy', 'SCALE_INCONSISTENT', 'design.sharedScales', []);
seed('legacy', 'ENCODING_CONTRAST_HIDDEN', 'one-outlier', (p) => {
  const src = p.manifest.resources.data[1];
  const data = JSON.parse(p.files[src.path]);
  data.features[6].properties.value = 10000;
  p.files[src.path] = data;
  src.sha256 = 'sha256:' + createHash('sha256').update(JSON.stringify(data)).digest('hex');
});

for (const [id, fn] of [
  ['absent', (root) => rmSync(join(root, 'mapbard.lock.json'))],
  ['story-edit', (root) => appendFileSync(join(root, 'story.json'), ' ')],
  ['data-edit', (root) => appendFileSync(join(root, 'points.geojson'), ' ')],
])
  seed('plain', 'INPUT_STALE', id, (p) => (p.afterLock = fn));
field('plain', 'VERSION_UNSUPPORTED', 'story.formatVersion', '8.0.0');
seed('plain', 'VERSION_UNSUPPORTED', 'lock-version', (p) => {
  p.afterLock = (root, lock) =>
    writeFileSync(
      join(root, 'mapbard.lock.json'),
      JSON.stringify({ ...lock, lockVersion: '8.0.0' }),
    );
});
field('plain', 'FIELD_UNKNOWN', 'manifest.unexpected', true);
field('plain', 'FIELD_UNKNOWN', 'story.scenes.0.unexpected', true);
field('plain', 'EXTENSION_REQUIRED', 'manifest.extensions', {
  'org.example.map': { required: true, payload: {} },
});
seed('plain', 'EXTENSION_REQUIRED', 'mixed-extensions', (p) => {
  p.manifest.extensions = {
    'org.example.extra': { required: false, payload: {} },
    'org.example.alt': { required: true, payload: null },
  };
});
seed('plain', 'RESOURCE_MISSING', 'missing-path', (p) => delete p.files['path.geojson']);
seed('publication', 'RESOURCE_MISSING', 'missing-media', (p) => delete p.files['ferry.png']);
field('plain', 'ASSET_PATH_INVALID', 'manifest.resources.data.0.path', '../path.geojson');
field('plain', 'TEXT_RAW_IDENTIFIER', 'story.scenes.0.title', 'published_flow');
field('plain', 'TEXT_RAW_IDENTIFIER', 'story.scenes.1.narration', 'Peak daily_measurement.');
field('plain', 'TEXT_UNIT_UNFORMATTED', 'story.scenes.0.narration', 'Area in km^2');
field('plain', 'TEXT_UNIT_UNFORMATTED', 'story.scenes.1.title', 'Flow in m^3/s');
field(
  'plain',
  'TEXT_OVERFLOW_LIKELY',
  'story.scenes.1.narration',
  'A long explanation. '.repeat(60),
);
field('plain', 'ID_DUPLICATE', 'story.scenes.1.id', 'first');
field('plain', 'ID_DUPLICATE', 'manifest.resources.data.1.id', 'path');
field('contrast', 'PALETTE_CONTRAST_LOW', 'story.sharedScales.0.palette.1', '#fefefe');
field('plain', 'PALETTE_CONTRAST_LOW', 'story.scenes.0.layers.0.constant', { color: '#fefefe' });
seed('contrast', 'ENCODING_CONTRAST_HIDDEN', 'same-class', (p) => {
  const data = JSON.parse(p.files['second.geojson']);
  data.features[0].properties.reading = 3.5;
  p.files['second.geojson'] = data;
});
seed('contrast', 'ENCODING_CONTRAST_HIDDEN', 'outlier', (p) => {
  const data = JSON.parse(p.files['first.geojson']);
  data.features[0].properties.reading = 40;
  p.files['first.geojson'] = data;
});
// The current loader diagnoses edited source bytes as INPUT_STALE. Exercise the
// independent publication boundary where copies are rechecked against the lock.
seed('publication', 'RESOURCE_HASH_MISMATCH', 'changed-image', (p) => {
  p.beforeWrite = (root) => appendFileSync(join(root, 'ferry.png'), ' ');
});
seed('publication', 'ASSET_COLLISION', 'page-name', (p) => {
  p.beforeWrite = (_, bundle) => (bundle.mediaCopies[0].bundlePath = 'INDEX.HTML');
});
seed('publication', 'RESOURCE_HASH_MISMATCH', 'wrong-copy-digest', (p) => {
  p.beforeWrite = (_, bundle) => (bundle.mediaCopies[0].sha256 = 'sha256:' + '0'.repeat(64));
});
seed('publication', 'ASSET_COLLISION', 'directory-name', (p) => {
  p.beforeWrite = (_, bundle) => (bundle.mediaCopies[0].bundlePath = 'vendor');
});
for (const i of [0, 1]) {
  field('plain', 'SPATIAL_EXTENT_DISCONNECTED', 'story.scenes.' + i + '.camera.center', [125, 52]);
}
const layer = 'story.scenes.0.layers.0';
const particle = layer + '.particles';
field('particles', 'PARTICLE_SATURATION', particle + '.spacingAtMaxPx', 3);
field('particles', 'PARTICLE_PATH_DETAIL', 'story.scenes.0.camera.zoom', 12);
seed(
  'particles',
  'PARTICLE_SATURATION',
  'tight-spacing',
  (p) => (p.story.scenes[0].layers[0].particles.spacingAtMaxPx = 1.6),
);
seed('particles', 'PARTICLE_PATH_DETAIL', 'deep-zoom', (p) => (p.story.scenes[0].camera.zoom = 13));
seed(
  'particles',
  'BUDGET_EXCEEDED',
  'slot-limit',
  (p) => (p.story.scenes[0].layers[0].particles.spacingAtMaxPx = 0.00001),
);
field('particles', 'REFERENCE_MISSING', particle + '.density.sourceId', 'absent');
field('particles', 'REFERENCE_MISSING', particle + '.path', ['path/missing']);
field('particles', 'REFERENCE_MISSING', particle + '.density.attribute', 'absent');
field('particles', 'REFERENCE_MISSING', particle + '.density.reaches', [
  { observation: 'absent', from: 0, to: 1 },
]);
field('models', 'DEPTH_UNSEEN', 'story.scenes.0.camera.pitch', 0);
field('models', 'REFERENCE_MISSING', layer + '.model.assetId', 'absent');
field('models', 'REFERENCE_MISSING', layer + '.model.parts.panel.heightAttribute', 'absent');
field(
  'models',
  'ASSET_LICENSE_MISSING',
  'manifest.resources.models.0.attribution.license',
  undefined,
);
field('models', 'ASSET_PATH_INVALID', 'manifest.resources.models.0.path', '../panel.glb');
seed(
  'models',
  'ASSET_LICENSE_MISSING',
  'blank-license',
  (p) => (p.manifest.resources.models[0].attribution.license = '   '),
);
seed('models', 'MEASUREMENT_REQUIRED', 'missing-height', (p) => {
  const data = JSON.parse(p.files['points.geojson']);
  data.features[0].properties.height = null;
  p.files['points.geojson'] = data;
});
field(
  'models',
  'CAPABILITY_UNSUPPORTED',
  'manifest.resources.models.0.attribution.license',
  'CC-BY-4.0',
);
field('models', 'MEASUREMENT_INCOMPATIBLE', 'manifest.resources.data.1.attributes.0.unit', 'MW');
for (const [name, limit] of [
  ['file-limit', 2 ** 23],
  ['file-warning', 2 ** 21],
])
  seed('models', 'ASSET_BUDGET_EXCEEDED', name, (p) => {
    // GLB permits space padding in its JSON chunk. Keep both byte counts valid.
    const orig = p.files['panel.glb'];
    const size = orig.readUInt32LE(12);
    const padding = Buffer.alloc(limit + 4 - orig.length, 32);
    const enlarged = Buffer.concat([
      orig.subarray(0, 20 + size),
      padding,
      orig.subarray(20 + size),
    ]);
    enlarged.writeUInt32LE(enlarged.length, 8);
    enlarged.writeUInt32LE(size + padding.length, 12);
    p.files['panel.glb'] = enlarged;
  });
for (const [i, name] of ['swipe', 'synced', 'slope', 'multiples'].entries()) {
  const scene = 'story.scenes.' + i;
  field('views', 'CAPABILITY_UNSUPPORTED', scene + '.camera.pitch', 35);
  if (name !== 'slope')
    field('views', 'REFERENCE_MISSING', scene + '.comparison.panels.0.layerId', 'missing');
  if (name !== 'synced')
    field('views', 'REFERENCE_MISSING', scene + '.chart.featureIds', ['unknown']);
  if (name === 'swipe' || name === 'multiples')
    seed('views', 'REFERENCE_AMBIGUOUS', name + '-reversed', (p) =>
      p.story.scenes[i].chart.layerIds.reverse(),
    );
}
field('views', 'SCALE_INCONSISTENT', 'story.sharedScales', []);
seed('views', 'SCALE_INCONSISTENT', 'partial-membership', (p) =>
  p.story.sharedScales[0].members.pop(),
);
field(
  'views',
  'TEXT_OVERFLOW_LIKELY',
  'story.scenes.0.chapter.title',
  'Inspect the sample again. '.repeat(40),
);
field('views', 'VALUE_INVALID', 'story.scenes.0.comparison.initialFraction', 1.5);
field('views', 'VALUE_INVALID', 'story.scenes.3.chart.orderLabel', undefined);

field('density', 'DEPTH_UNSEEN', 'story.scenes.0.camera.pitch', 0);
field('density', 'MEASUREMENT_REQUIRED', layer + '.encode.attribute', 'population_2020');
for (const [key, value] of [
  ['numerator', undefined],
  ['multiplier', 1000],
]) {
  seed('density', 'DENOMINATOR_ARITHMETIC_MISMATCH', 'invalid-' + key, (p) => {
    const a = p.manifest.resources.data[0].attributes.find((a) => a.name === 'density_per_km2');
    a[key] = value;
  });
}
seed('density', 'DENOMINATOR_ARITHMETIC_MISMATCH', 'raw-count', (p) => {
  const src = p.manifest.resources.data[0];
  const row = p.files[src.path].features[0].properties;
  row.density_per_km2 = row.population_2020;
});
seed(
  'hexbin',
  'ENCODING_AREA_DISTORTED',
  'latitudinal-span',
  (p) => (p.files['points.geojson'].features[1].geometry.coordinates[1] = 60),
);
seed(
  'hexbin',
  'ENCODING_AREA_DISTORTED',
  'southern-span',
  (p) => (p.files['points.geojson'].features[0].geometry.coordinates[1] = -55),
);
field('interval', 'MEASUREMENT_INCOMPATIBLE', 'story.calculations.0.op', 'percent-change');
for (const n of [2, 7, 2051]) {
  seed(
    'annual',
    n > 2048 ? 'BUDGET_EXCEEDED' : 'PROCESS_EVIDENCE_INSUFFICIENT',
    'length-' + n,
    (p) => (p.files['annual.geojson'] = annual(n)),
  );
}

const first = 'story.scenes.0.';
for (const path of ['title', 'narration', 'annotations.0.text']) {
  for (const [code, text] of [
    ['BINDING_UNRESOLVED', '{{bind:not-present}}'],
    ['CLAIM_NUMBER_UNBOUND', 'Texas received 77,161 people.'],
    ['CLAIM_NUMBER_CONTRADICTED', 'Texas received 888,881 people.'],
    ['RANK_UNCERTAINTY_OVERLAP', 'Nevada ranks {{bind:nevada-rank|field=rank}}.'],
  ])
    seed('evidence', code, path + '-' + code.toLowerCase(), (p) => {
      const scene = p.story.scenes[0];
      if (path === 'annotations.0.text') scene.annotations[0].text = text;
      else scene[path] = text;
    });
}
for (const [id, fn] of [
  ['result', (row) => row.value++],
  ['lineage', (row) => row.inputs[0].value++],
  ['formula', (row) => (row.formula = 'Different calculation')],
  ['source', (row) => (row.inputs[0].featureId = 'california-to-nevada')],
])
  seed(
    'evidence',
    'COMPUTATION_STALE',
    id,
    (p) =>
      (p.afterLock = (root, lock) => {
        fn(lock.calculations['texas-estimate']);
        writeFileSync(join(root, 'mapbard.lock.json'), JSON.stringify(lock));
      }),
  );
field('evidence', 'NARRATIVE_COMPARISON_UNENCODED', first + 'discourse.narrativeRole', 'compare');
field('evidence', 'AGENCY_CONTROLS_MISSING', first + 'discourse.readerAgency', 'open');
field('evidence', 'QUALIFICATION_OMITTED', first + 'scenario.mechanism', 'causal');
field('interval', 'QUALIFICATION_OMITTED', first + 'scenario', { mechanism: 'causal' });
field('plain', 'AGENCY_CONTROLS_MISSING', first + 'discourse', {
  narrativeRole: 'develop',
  emphasis: 'medium',
  readerAgency: 'open',
});
for (const kind of ['comparison', 'rank', 'ratio']) {
  seed(
    'evidence',
    kind === 'comparison' ? 'NARRATIVE_COMPARISON_UNENCODED' : 'RELATIONSHIP_UNENCODED',
    'missing-' + kind,
    (p) => (p.story.scenes[0].scenario.relationship.kind = kind),
  );
}
for (const kind of ['trend', 'change']) {
  seed(
    'evidence',
    'PROCESS_EVIDENCE_INSUFFICIENT',
    'missing-' + kind,
    (p) => (p.story.scenes[0].scenario.process = { kind }),
  );
}
