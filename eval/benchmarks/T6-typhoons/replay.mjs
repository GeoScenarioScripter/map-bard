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
const [ib, context] = argv.slice(2);

const tracks = new Map();
const fixes = [];
for (const line of source(ib).split(/\r?\n/)) {
  if (!/^(2022299N11134|2024225N22135|2024233N15148),/.test(line)) continue;
  const row = line.split(',');
  if (row[13] !== 'main' || row[17] !== 'jtwc_wp' || row[16][0] !== 'O') continue;
  for (const k of [19, 20, 23, 24]) assert(row[k].trim() && Number.isFinite(+row[k]));
  const [sid, , , , , storm, iso] = row;
  const utc = iso.replace(' ', 'T') + 'Z';
  const coordinates = [+row[20], +row[19]];
  fixes.push({
    type: 'Feature',
    id: sid + '-' + iso.replace(/\D/g, ''),
    geometry: { type: 'Point', coordinates },
    properties: { sid, storm, utc, wind_kt: +row[23], pressure_hpa: +row[24] },
  });
  if (!tracks.has(sid))
    tracks.set(sid, {
      type: 'Feature',
      id: sid,
      properties: { storm, times: [] },
      geometry: { type: 'LineString', coordinates: [] },
    });
  const track = tracks.get(sid);
  track.properties.times.push(utc);
  track.geometry.coordinates.push(coordinates);
}
assert.equal(fixes.length, 111);
verify('fixes', fixes);
verify('tracks', [...tracks.values()]);

const codes = 'CHN PHL TWN KOR PRK JPN VNM KHM THA MYS BRN IDN LAO'.split(' ');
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
