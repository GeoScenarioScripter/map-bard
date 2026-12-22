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
`story.json`. In package version 0.4.0 the authored format and lockfile remain at 0.2.0. A `flow-particles` layer requires `particles` options including a path and density binding. A `model` layer requires `model` options referencing an asset in `resources.models`. The lock can carry `modelProfiles`. Layer motion supports the `phase` property.

This development branch accepts compiled spec 0.6.0. Rebuild older compiled files from the authored project with `mapbard build`. Compiled spec 0.5.0 added particle reaches with provenance and a table of referenced models with hashes, profiles and attribution. Supply the matching GLB bytes separately in the `modelBytes` field of `PublicationInputsSchema`. `TECHNIQUE_BACKENDS` maps every `COMPILED_TECHNIQUES` entry to
its runtime tier. Lists such as
`THEME_PRESETS`, `LAYOUT_TEMPLATES`, `CAMERA_PRESETS` and `CAPABILITY_IDS`
are exported for tools that offer choices. For a ready-to-use CLI, see
[`mapbard`](https://www.npmjs.com/package/mapbard). [Source and examples](https://github.com/GeoScenarioScripter/map-bard).
MIT licensed.
