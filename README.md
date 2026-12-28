# MapBard

MapBard turns plain project files into a static, scrollable map story. A coding agent or a human writes the story. The CLI checks it against the source data and builds a page you can open from disk or serve on the web.

The [npm CLI](https://www.npmjs.com/package/mapbard) requires Node.js 20 or later. Run `npx mapbard --help` or install it with `npm install --global mapbard`. The examples below use the **workspace CLI** to build the checked-in examples.

## Five-minute quickstart

Use Node 20+ and pnpm 9.15.0. Run these commands from the repository root.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm -r build
node packages/cli/dist/bin.js capabilities
node packages/cli/dist/bin.js init my-story
node packages/cli/dist/bin.js --project my-story add examples/projects/potomac/data/potomac-2024-10-01.geojson --id gauges --attribution "U.S. Geological Survey daily values"
node packages/cli/dist/bin.js --project my-story inspect gauges
```

The CLI copies the GeoJSON into `my-story/data/` and registers it in `mapbard.json`. The source has three point features with stable IDs. Edit `my-story/mapbard.json` to give the project an accurate title and intent. Replace `my-story/story.json` with the following story about the gauge locations.

```json
{
  "formatVersion": "0.2.0",
  "scenes": [
    {
      "id": "gauges",
      "title": "Three Potomac gauges",
      "narration": "These points locate three U.S. Geological Survey gauges on the Potomac River.",
      "layers": [{ "id": "locations", "sourceId": "gauges", "technique": "point" }],
      "camera": { "center": [-77.65, 39.3], "zoom": 7 },
      "annotations": []
    }
  ],
  "sharedScales": []
}
```

Validate the story, preview it and build the site.

```sh
node packages/cli/dist/bin.js --project my-story lock
node packages/cli/dist/bin.js --project my-story check
node packages/cli/dist/bin.js --project my-story preview --open
node packages/cli/dist/bin.js --project my-story build
```

Stop `preview` with Ctrl+C before running `build`. Open `my-story/out/index.html` to read the story. The adjacent `verification.json` lists input hashes and online hosts. Add `--offline` to `build` to remove online basemaps and terrain while keeping local layers.

## Explore the world atlas

[Ten real-world stories](examples/atlas/README.md) follow Hurricane Beryl, a solar eclipse,
coral loss, electricity access and more. Each story has four scenes and local evidence
behind the figures. After the workspace build, run

```sh
node examples/scripts/build-atlas.mjs
```

Open `out/atlas/index.html` in a WebGL2 browser. Use the cover arrows or choose **All stories**.
Scroll through a story and select a figure to inspect its source. The collection works offline.
The [guide](examples/atlas/README.md#sources-and-scene-recipes) links to the sources and
explains how to adapt each example.

## Try the comparison galleries

Use the workspace CLI after the build above, with `node packages/cli/dist/bin.js` for the local release candidate.

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-comparison build --offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-chapter build --offline
```

Open each project's `out/index.html` in a WebGL2 browser. Keep the output folder together. Both galleries use fictional river data and run from disk with zero network requests.

- **[Reading the river](fixtures/visual/gallery-comparison/README.md)** uses the `split` layout. Drag the divider or focus it and press the arrow keys. Home reveals day two. End reveals day one. The bars keep both readings visible. Tab to a row to locate a gauge, press Enter or tap a row or circle to pin it, and press Escape to clear.
- Scroll to the synchronized maps and focus either pane. Arrows pan both maps, + and − zoom, and Home resets. Compare the slopes, then follow the sparkline across the three fixed panels. Its order runs downstream on a single day.
- **[At three bends](fixtures/visual/gallery-chapter/README.md)** puts a title before each act. Choose **Explore chapter** to reach the first map. On a phone, scroll inside the card for the last row and credits. A `TEXT_OVERFLOW_LIKELY` warning prompts this check.

To capture both viewport sizes, run the [visual check](packages/cli/README.md#check-the-page-visually) with Chrome or Chromium installed. Look in each project's `.mapbard-visual/captures/` for the report and contact sheet. The reference images come from Linux, so differences on other platforms can produce warnings.

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-comparison check --visual --network offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-chapter check --visual --network offline
```

## Try the three.js examples

After building the workspace, run these commands from the repository root.

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac build --offline
node packages/cli/dist/bin.js --project examples/projects/allegheny-front build --offline
```

Open `out/index.html` inside each project. Omit `--offline` to include the online basemap and terrain.

- The [Potomac atlas](examples/projects/potomac/README.md) and [night variant](examples/projects/potomac-night/) compare two October days at three USGS gauges. Dot density encodes daily mean discharge. The assignment of readings to river reaches and the speed of the dots are illustrative.
- [Allegheny Front](examples/projects/allegheny-front/README.md) compares three turbines using credited U.S. Wind Turbine Database v9.1 records. One [CC0-1.0 turbine model](examples/assets/README.md) takes its hub height and rotor diameter from the data. Blade rotation is illustrative.

Both examples use the local three.js tier. Only the turbine story needs `compiled-models.js`. Stories without particles or models omit `vendor/tier-three.js`.

## With a coding agent

Install the authoring pack in a project, then give the agent the data files, their source credits and the story intent.

```sh
node packages/cli/dist/bin.js --project my-story skill install --claude
# Or: node packages/cli/dist/bin.js --project my-story skill install --codex
```

Ask the agent to follow the installed MapBard skill, inspect the registered sources, edit `mapbard.json` and `story.json`, and run `lock`, `check`, `preview`, and `build`. The agent should never edit `mapbard.lock.json` or published output by hand. The [skill pack](skills/mapbard/SKILL.md) explains the current format and supported techniques.

## Development

```sh
corepack pnpm -r build
corepack pnpm test
corepack pnpm lint
```

The test suite includes a headless Chrome smoke test. Set `MAPBARD_CHROME_PATH` if Chromium or Chrome is not discoverable. The routine test stubs the online basemap style so it does not depend on public tile availability. Run `corepack pnpm test:basemap:live` for a live OpenFreeMap check and screenshot, and `corepack pnpm test:pack` to pack every publishable package, install the tarballs outside the workspace, and verify skill installation, offline builds and the Potomac page in Chromium. `playwright-core` 1.64.1 is an Apache-2.0 development dependency.

## Packages and releases

The CLI publishes as [`mapbard`](https://www.npmjs.com/package/mapbard). The four
libraries publish under [`@mapbard`](https://www.npmjs.com/org/mapbard).
Changesets 2.29.7 (MIT) manages versions and changelogs. [CI](.github/workflows/ci.yml)
checks Windows, macOS and Linux. The [manual release workflow](.github/workflows/release.yml)
repeats those checks before publishing with the GitHub `npm` environment secret.

MapBard 0.4.0 includes the V2 techniques planned for 0.3.0. They cover columns, normalized extrusions, change symbols, hexbins, arcs, trips and the optional deck.gl tier. See the [MapLibre gallery](fixtures/visual/gallery-maplibre/README.md), [deck.gl gallery](fixtures/visual/gallery-deck/README.md) and [migration flows](examples/projects/migration-flows/README.md).

Version 0.4.0 shipped all five packages and the authoring pack together. V3 adds `flow-particles`, `model` and `phase` tracks. See the [three.js gallery](fixtures/visual/gallery-three/README.md). Version 0.3.0 was an intermediate changelog step only.

MapBard 0.5.0 introduced [swipe, synchronized maps and small multiples](#try-the-comparison-galleries), linked bar, slope and sparkline charts, and the `split` and `chapter` layouts. It used 0.2.0 projects and compiled spec 0.6.0. Existing publications retain their own player.

## Trace a number to its source

Use the 0.6.2 workspace build for [Atlas](examples/projects/potomac-evidence), [Night](examples/projects/potomac-night-evidence) or the [evidence gallery](fixtures/visual/gallery-evidence). Projects with calculations use format and lock 0.3.0. The compiler emits 0.7.0 for both 0.2.0 and 0.3.0 projects.

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac-evidence explain point-of-rocks-change
node packages/cli/dist/bin.js --project examples/projects/potomac-evidence --json audit
node packages/cli/dist/bin.js --project examples/projects/potomac-evidence build --offline
```

Open `examples/projects/potomac-evidence/out/index.html`. At Point of Rocks, select the change of −21,580 ft³/s to compare the two daily means, their dates and the station limitations. The [binding reference](skills/mapbard/references/evidence-bindings.md) explains how to author a calculation and when to refresh the lock.

See [current status](docs/STATUS.md), the [rendering design](docs/visual-engine.md#comparison) and the [roadmap](docs/ROADMAP.md).
