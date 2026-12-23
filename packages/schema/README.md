# @mapbard/schema

Versioned Zod contracts for MapBard project files, stories, lockfiles, compiled
publications, and diagnostics. Use this package to validate MapBard data or
generate JSON Schema for editors and authoring tools.

## Install

```sh
npm install @mapbard/schema
```

Requires Node.js 20 or later.

## Usage

```js
import { readFile } from 'node:fs/promises';
import { ProjectV2Schema, projectJsonSchema } from '@mapbard/schema';

const project = JSON.parse(await readFile('mapbard.json', 'utf8'));
const result = ProjectV2Schema.safeParse(project);
if (!result.success) console.error(result.error.issues);

const editorSchema = projectJsonSchema(); // JSON Schema for mapbard.json
```

`StoryV2Schema` and `storyJsonSchema()` provide the corresponding contracts for
`story.json`. A `flow-particles` layer requires `particles` options including a path and density binding. A `model` layer requires `model` options referencing an asset in `resources.models`. The lock can carry `modelProfiles`. Layer motion supports the `phase` property.

For evidence-bound stories use `ProjectV3Schema`, `StoryV3Schema` and `LockV3Schema` with version 0.3.0. Pass `'0.3.0'` to both JSON Schema helpers. Their default remains 0.2.0. Package version 0.6.0 uses compiled spec 0.7.0, including the evidence catalog, text spans, linked observations and chapter capture IDs. The optional scene fields have dedicated contracts.

- `ComparisonSchema` takes two panels for `swipe` or `synced` and two to four for `small-multiples`. Only swipe takes `initialFraction`, required from 0 through 1.
- `ChartSchema` takes ordered `layerIds` and `featureIds` and either a `labelAttribute` or a `labels` map. A bar chart accepts one or more series, a slope exactly two, and a sparkline at least three with an `orderLabel`.
- `ChapterSchema` supplies a title before a data scene in the `chapter` layout. Start the first scene with a chapter. `chapterCaptureId(sceneId)` returns the separate title identifier.

Use project validation and compilation to check references and pair the actual observations. Rebuild older compiled files from the authored project with `mapbard build`.

Compiled spec 0.5.0 added particle reaches with provenance and a table of referenced models with hashes, profiles and attribution. Supply the matching GLB bytes separately in the `modelBytes` field of `PublicationInputsSchema`. `TECHNIQUE_BACKENDS` maps every `COMPILED_TECHNIQUES` entry to
its runtime tier. Lists such as
`THEME_PRESETS`, `LAYOUT_TEMPLATES`, `CAMERA_PRESETS` and `CAPABILITY_IDS`
are exported for tools that offer choices. For a ready-to-use CLI, see
[`mapbard`](https://www.npmjs.com/package/mapbard). [Source and examples](https://github.com/GeoScenarioScripter/map-bard).
MIT licensed.
