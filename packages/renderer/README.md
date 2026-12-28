# @mapbard/renderer

Generate a static MapBard publication from a validated, compiled story. This
package includes the browser player and bundled MapLibre assets used by the
generated site. The output can open from `file://` without an application
server.

## Install

```sh
npm install @mapbard/renderer
```

Requires Node.js 20 or later.

## Usage

```js
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';

const result = renderCompiled(compiled, publication);
if (result.ok) {
  const output = await writeCompiledBundle(result.value, './out');
  if (!output.ok) console.error(output.diagnostics);
} else console.error(result.diagnostics);
```

`compiled` and `publication` must satisfy the contracts in
[`@mapbard/schema`](https://www.npmjs.com/package/@mapbard/schema) (compiled
spec 0.7.0 for package version 0.6.2). Rebuild older compiled stories
from their authored files with `mapbard build`. The player draws the resolved theme and layout (with a phone
bottom sheet), theme-tinted basemaps with terrain, hillshade and sky, legends,
scale bars, and callouts placed clear of panels and controls every frame.
Scroll progress drives camera, layer and callout tracks, and readers who ask
for reduced motion get the scene's configured reduced-motion policy. The page exposes
`data-mb-state` and a `window.MapBardStory` hook for testing. Most authors
should use [`mapbard build`](https://www.npmjs.com/package/mapbard), which handles
validation, source files, and offline mode for them. [Source and examples](https://github.com/GeoScenarioScripter/map-bard).
MIT licensed.

## Optional renderers

The player loads only the tiers a story uses. Scripts are local IIFEs so a story can open from disk. Use the CLI's `build --offline` to remove online basemap and terrain requests.

- MapLibre handles the base map, columns, normalized extrusions, change symbols and hexbins.
- Arcs and timestamped trips use interleaved deck.gl and require Mercator without terrain.
- `flow-particles` and `model` share a three.js custom layer backend with Mercator terrain support. A `phase` track drives particle travel and rotating model parts.

Pass matching GLB bytes in `publication.modelBytes` for each model listed in `compiled.models`. The renderer verifies the SHA-256 digests, includes model credits and embeds the assets in `compiled-models.js`. A particle-only story omits this file.

## Comparisons and charts

The renderer adds `vendor/tier-compare.js` and
`vendor/style-compare.css` for comparisons, `vendor/tier-charts.js` and
`vendor/style-charts.css` for charts, or both pairs for a story using both.
The `split` and `chapter` layouts alone need neither pair. Keep all generated
files together when copying a publication.

Use a browser with WebGL2 enabled. Swipe clips two sets of SVG circles
over one map and can use terrain. Synchronized maps use two live WebGL
contexts while visible. Small multiples copy a single local render into
fixed panels. Both multi-map modes require a flat local basemap. A missing
script or lost comparison context can prevent playback even offline.

The HTML chart rows expose the source readings alongside SVG marks.
Focus a row to highlight its site, press Enter to pin it and Escape to
clear. The [gallery walkthrough](https://github.com/GeoScenarioScripter/map-bard#try-the-comparison-galleries)
includes keyboard and pointer controls for each map.

## Evidence

Stories with bound figures include `vendor/tier-evidence.js` and
`vendor/style-evidence.css`. Select a figure with a pointer or keyboard to
read its operation, inputs, sources and qualifications offline. Escape
closes the dialog and returns focus. Only following a source link needs
access to that source. Stories without bindings omit both assets.

## Bundled third-party assets

The publication bundles the following assets as needed.

| Asset                                                             | Version | Licence                        |
| ----------------------------------------------------------------- | ------- | ------------------------------ |
| MapLibre GL JS (`vendor/`)                                        | 6.1.0   | BSD-3-Clause                   |
| deck.gl (`vendor/tier-deck.js`, when used)                        | 9.4.0   | MIT                            |
| three.js with meshopt decoder (`vendor/tier-three.js`, when used) | 0.186.1 | MIT                            |
| Inter, Latin variable (`fonts/`)                                  | 5.3.0   | OFL-1.1, licence file included |
| Source Serif 4, Latin variable (`fonts/`)                         | 5.3.0   | OFL-1.1, licence file included |

Fonts come from the `@fontsource-variable` packages. A build copies only the
families its theme uses.

For blinded study builds, pass `{ blindEvaluation: true }` as the third argument to `renderCompiled`. This removes only the footer byline. Source credits, qualifications and map attribution remain visible.
