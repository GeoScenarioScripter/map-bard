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
const [pop, area, ages, map] = argv.slice(2);

const shapes = JSON.parse(source(map)).features;
const population = JSON.parse(source(pop)),
  land = JSON.parse(source(area)),
  median = JSON.parse(source(ages));
// ISO 3166-2 to Eurostat NUTS 2. No aggregation or spatial interpolation.
const regions = {
  'AT-1': 'AT11',
  'AT-3': 'AT12',
  'AT-9': 'AT13',
  'AT-2': 'AT21',
  'AT-6': 'AT22',
  'AT-4': 'AT31',
  'AT-5': 'AT32',
  'AT-7': 'AT33',
  'AT-8': 'AT34',
  'ES-O': 'ES12',
  'ES-S': 'ES13',
  'ES-NA': 'ES22',
  'ES-LO': 'ES23',
  'ES-M': 'ES30',
  'ES-PM': 'ES53',
  'ES-MU': 'ES62',
  'ES-CE': 'ES63',
  'ES-ML': 'ES64',
};
function cell(table, geo, extra = {}) {
  const selection = { freq: 'A', time: '2023', geo, ...extra };
  const i = table.id.reduce(
    (index, key, j) => index * table.size[j] + table.dimension[key].category.index[selection[key]],
    0,
  );
  assert.equal(table.status?.[i], undefined);
  assert(Number.isFinite(table.value[i]));
  return table.value[i];
}
verify(
  'regions',
  Object.entries(regions).map(([iso, id]) => {
    const matches = shapes.filter((f) => f.properties.iso_3166_2 === iso);
    assert.equal(matches.length, 1);
    return {
      type: 'Feature',
      id,
      geometry: matches[0].geometry,
      properties: {
        iso,
        name: population.dimension.geo.category.label[id],
        population: cell(population, id, { unit: 'NR', sex: 'T', age: 'TOTAL' }),
        land_km2: cell(land, id, { unit: 'KM2', landuse: 'L0008' }),
        median_age: cell(median, id, { unit: 'YR', indic_de: 'MEDAGEPOP' }),
      },
    };
  }),
);
