# @mapbard/core

The deterministic project engine behind the MapBard CLI. It loads and validates
plain-file projects, profiles geographic sources, checks lockfile freshness, and
compiles scenes into a resolved publication spec. It does not call an LLM.

## Install

```sh
npm install @mapbard/core
```

Requires Node.js 20 or later.

## Usage

```js
import { loadProjectV2 } from '@mapbard/core';

const result = await loadProjectV2('./my-story');
if (!result.ok) console.error(result.diagnostics);
```

`loadProjectV2` reads `mapbard.json`, `story.json` and `mapbard.lock.json`. Use `refreshProjectLock` after reviewing input changes. For local CC0-1.0 GLBs, the lock records the file digest and a profile including named nodes, bounds, triangles and textures. A stale digest or profile produces `INPUT_STALE`.

In package version 0.4.0, `compileProject` converts authored format 0.2.0 to compiled spec 0.5.0. This development branch emits 0.6.0. It resolves themes, layout, scales, legends, callouts and motion. Derived sources preserve input hashes and parameters for joins, hexbins and particle reaches. Generated change labels carry their inputs. Authors remain responsible for claims in narration.

For scenes with `comparison` or `chart`, `compileProject` resolves an ordered
`observations` table. Each series points to a distinct source, a runtime layer
and a labelled observation. A chart row selects a feature by ID. Reordering a
file preserves the pairing. Across series the compiler checks matching IDs,
a common identifier column with unique values, and exact longitude and latitude.
It rejects missing observations, conflicting identities and mismatched
quantities, units or denominators. A single zero-based circle-area scale
applies to all series. Nonnegative, finite measurements are required.

For `flow-particles`, the compiler resolves the reach assignment and shared density domain. For `model`, it checks point features and named parts, resolves physical dimensions in metres and checks asset budgets. Only referenced models enter the compiled model table.

`critiqueProject` returns warnings for reader-facing problems such as
raw identifiers, unformatted units, comparisons hidden in one colour class,
low mark contrast, unseen height, unequal hexbin ground areas and narration too
long for a phone. It also flags crowded particles and close-ups of generalized paths. Most authors
should use the [`mapbard` CLI](https://www.npmjs.com/package/mapbard), which
connects these steps. [Source and examples](https://github.com/GeoScenarioScripter/map-bard).
MIT licensed.
