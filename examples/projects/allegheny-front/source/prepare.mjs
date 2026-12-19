// Rebuild from the three original CSV rows or extract them from the pinned national CSV.
// No network access. Run from the repo after a checkout with LF data files.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { URL } from 'node:url';
import { argv } from 'node:process';
import assert from 'node:assert/strict';

const local = (name) => new URL(name, import.meta.url);
const ids = ['3012454', '3135912', '3137016'];
const original = local('uswtdb-v9.1.csv');
function pinned(file, digest) {
  const bytes = readFileSync(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  return bytes.toString('utf8');
}
if (argv[2]) {
  const [header, ...rows] = pinned(
    argv[2],
    'a77c72ca94e3882bd6995d6bb5a933c3f39b776b4afb127d2cd9ca591964c0ac',
  )
    .trimEnd()
    .split(/\r?\n/);
  const selected = ids.map((id) => {
    const matches = rows.filter((row) => row.startsWith(id + ','));
    assert.equal(matches.length, 1);
    return matches[0];
  });
  writeFileSync(original, [header, ...selected, ''].join('\n'));
}
const [header, ...rows] = pinned(
  original,
  '36916073aeb43f5a02fb8293723d2b1bc250adb7e1f0c45e6d65e9f8824abb70',
)
  .trimEnd()
  .split('\n');
const features = rows.map((line, i) => {
  // These three rows have no quoted fields.
  assert.ok(!line.includes('"'));
  const values = line.split(',');
  const keys = header.split(',');
  assert.equal(values.length, keys.length);
  const row = Object.fromEntries(keys.map((k, j) => [k, values[j]]));
  assert.equal(row.case_id, ids[i]);
  return {
    type: 'Feature',
    id: 'wt-' + row.case_id,
    properties: { p_name: row.p_name, t_hh: Number(row.t_hh), t_rd: Number(row.t_rd) },
    geometry: { type: 'Point', coordinates: [Number(row.xlong), Number(row.ylat)] },
  };
});
assert.equal(features.length, ids.length);
function save(name, features) {
  writeFileSync(
    local('../data/' + name + '.geojson'),
    JSON.stringify({ type: 'FeatureCollection', features }) + '\n',
  );
}
save('turbines', features);

// A 100 m horizontal diameter gives readers a constant reference at every site.
// Use bearings around the point on the same mean-radius sphere as MapLibre.
function ring([lon, lat]) {
  const rad = Math.PI / 180,
    phi = lat * rad,
    d = 50 / 6371008.8;
  const points = Array.from({ length: 96 }, (_, i) => {
    const heading = (2 * Math.PI * i) / 96;
    const y = Math.asin(
      Math.sin(phi) * Math.cos(d) + Math.cos(phi) * Math.sin(d) * Math.cos(heading),
    );
    const dx = Math.atan2(
      Math.sin(heading) * Math.sin(d) * Math.cos(phi),
      Math.cos(d) - Math.sin(phi) * Math.sin(y),
    );
    return [+(lon + dx / rad).toFixed(8), +(y / rad).toFixed(8)];
  });
  return [...points, points[0]];
}
save(
  'rings',
  features.map(({ id, properties, geometry }) => ({
    type: 'Feature',
    id,
    properties: { p_name: properties.p_name },
    geometry: { type: 'LineString', coordinates: ring(geometry.coordinates) },
  })),
);

// Keep consecutive runs of Census vertices around the locator. Never connect
// a gap outside the window or draw the edge of the processing rectangle.
const states = JSON.parse(
  pinned(
    local('../../potomac-night/data/potomac-states-context.geojson'),
    '852616c38611ac39ac9f3cf38adb4ba77497a8b5f9a1203df94ee63f72ffc392',
  ),
);
const lines = [];
for (const { geometry, properties } of states.features) {
  if (!['MD', 'PA', 'WV'].includes(properties.state)) continue;
  for (const polygon of geometry.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry.coordinates) {
    let current = [];
    for (const [x, y] of polygon[0]) {
      if (x >= -81 && x <= -77 && y >= 38.3 && y <= 41) current.push([x, y]);
      else {
        if (current.length > 1) lines.push(current);
        current = [];
      }
    }
    if (current.length > 1) lines.push(current);
  }
}
save('boundaries', [
  {
    type: 'Feature',
    id: 'states',
    geometry: { type: 'MultiLineString', coordinates: lines },
    properties: {},
  },
]);
