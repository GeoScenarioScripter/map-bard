# @mapbard/knowledge

MapBard's catalog of supported map techniques, encoding prerequisites, and
keyless basemap and terrain providers. Use it to discover capabilities or
resolve a declared basemap without making a network request.

## Install

```sh
npm install @mapbard/knowledge
```

Requires Node.js 20 or later.

## Usage

```js
import { STAGE1_CAPABILITIES, resolveBasemap } from '@mapbard/knowledge';

const basemap = resolveBasemap({ provider: 'openfreemap', style: 'positron' });
console.log(STAGE1_CAPABILITIES.ids, basemap);
```

The catalog includes OpenFreeMap and VersaTiles styles plus Mapterhorn and AWS
Terrarium terrain metadata. The package also provides the theme presets
(`resolveTheme`, `THEME_PRESET_TOKENS`), layout frames (`resolveLayout`),
display formatters for units, numbers and titles, WCAG contrast helpers, the
critic rules (`critique`) and the publication size budgets (`sizeReport`,
`budgetDiagnostics`). For an authoring CLI, see
[`mapbard`](https://www.npmjs.com/package/mapbard). [Source and examples](https://github.com/GeoScenarioScripter/map-bard).
MIT licensed.

## Comparison and chart capabilities

The catalog includes `comparison.swipe`,
`comparison.synced`, `comparison.small-multiples`, `chart.bar`, `chart.slope`,
`chart.sparkline`, `layout.split` and `layout.chapter`. Use
`resolveLayout('split')` for a half-width desktop column and a phone sheet.
`resolveLayout('chapter')` supplies the frame for the map scenes between titles.

`resolveViewDisplay(compiled, scene)` returns series labels, source qualifications
and chart rows for a resolved scene with observations. Each mark includes
its numeric value and display text with the unit. The formatter preserves
the reading even when ordinary legend rounding would change it.

## Particle and model capabilities

`STAGE1_CAPABILITIES.ids` also includes `flow.particles`, `object.model` and `motion.phase`. The catalog's own version is independent of package and story versions. `particleRule` checks the camera's zoom range and warns when dense dots may merge (`PARTICLE_SATURATION`) or a generalized path may diverge from the mapped channel (`PARTICLE_PATH_DETAIL`).

## Evidence and size limits

`scenarioCritic(input)` checks scene intent, denominators and evidence on compiled 0.7.0 stories. Use `critique` for all static rules.

`SIZE_BUDGETS` sets gzip limits of 450 KiB for core JavaScript, 400 KiB each for deck.gl, comparisons and charts, 200 KiB for three.js, 15 KiB for evidence and 1,200 KiB for core plus all optional scripts. `sizeKind` counts `compiled-models.js` as data. The compiler checks separate limits for model assets.
