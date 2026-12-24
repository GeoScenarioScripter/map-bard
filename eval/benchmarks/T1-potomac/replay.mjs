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
const [river] = argv.slice(2);

const channel = JSON.parse(source(river)).features.find((f) => f.properties.name === 'Potomac');
assert.equal(channel.geometry.coordinates.length, 1);
verify('river', [
  {
    type: 'Feature',
    id: 'potomac',
    geometry: { type: 'LineString', coordinates: channel.geometry.coordinates[0] },
    properties: { name: 'Potomac' },
  },
]);
