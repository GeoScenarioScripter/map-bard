// Replay the archived source selection. Supply local files in the order in DATA_PROVENANCE.md.
import { readFileSync } from 'node:fs';
import { argv } from 'node:process';
import { URL } from 'node:url';
import assert from 'node:assert/strict';

function source(name) {
  return readFileSync(name, 'utf8');
}
function verify(name, features) {
  const expected = JSON.parse(source(new URL('data/' + name + '.geojson', import.meta.url)));
  assert.deepEqual({ type: 'FeatureCollection', features }, expected);
}
const [quake, context] = argv.slice(2);

// No free text before id. Read the final network columns from the right since place may contain commas.
const rows = source(quake)
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => row.split(','));
const features = rows
  .filter((r) => r.at(-2) === 'us' && r.at(-1) === 'us' && /^mw/.test(r[5]))
  .map((r) => ({
    type: 'Feature',
    id: r[11],
    geometry: { type: 'Point', coordinates: [+r[2], +r[1]] },
    properties: {
      utc: r[0],
      depth_km: +r[3],
      magnitude: +r[4],
      magnitude_type: r[5],
      updated: r[12],
    },
  }));
assert.equal(features.length, 1192);
verify('events', features);

const codes =
  'USA CAN MEX GTM BLZ HND NIC SLV CRI PAN COL ECU PER VEN CUB JAM DOM HTI PRI BHS TTO'.split(' ');
const outlines = JSON.parse(source(context))
  .features.filter((f) => codes.includes(f.properties.ADM0_A3))
  .map(({ geometry, properties: p }) => ({
    type: 'Feature',
    id: p.ADM0_A3,
    properties: { name: p.NAME },
    geometry,
  }));
assert.equal(outlines.length, codes.length);
verify('countries', outlines);
