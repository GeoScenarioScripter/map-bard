# MapBard

MapBard turns plain project files into a static, scrollable map story. A coding agent or a human writes the story. The CLI checks it against the source data and builds a page you can open from disk or serve on the web.

The [npm CLI](https://www.npmjs.com/package/mapbard) requires Node.js 20 or later. Run `npx mapbard --help` or install it with `npm install --global mapbard`. The examples below use the **workspace CLI** so you can try features under preparation for 0.4.0.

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

The test suite includes a headless Chrome smoke test. Set `MAPBARD_CHROME_PATH` if Chromium or Chrome is not discoverable. The routine test stubs the online basemap style so it does not depend on public tile availability. Run `corepack pnpm test:basemap:live` for a live OpenFreeMap check and screenshot, and `corepack pnpm test:pack` to pack every publishable package, install the tarballs outside the workspace, and verify skill installation and four offline stories. `playwright-core` 1.64.1 is an Apache-2.0 development dependency.

## Packages and releases

The CLI publishes as [`mapbard`](https://www.npmjs.com/package/mapbard). The four
libraries publish under [`@mapbard`](https://www.npmjs.com/org/mapbard).
Changesets 2.29.7 (MIT) manages versions and changelogs. [CI](.github/workflows/ci.yml)
checks Windows, macOS and Linux. The [manual release workflow](.github/workflows/release.yml)
repeats those checks before publishing with the GitHub `npm` environment secret.

The 0.3.0 Changeset covers columns, normalized extrusions, change symbols, hexbins, arcs, trips and the optional deck.gl tier. See the [MapLibre gallery](fixtures/visual/gallery-maplibre/README.md), [deck.gl gallery](fixtures/visual/gallery-deck/README.md) and [migration flows](examples/projects/migration-flows/README.md).

Wave 4.3 prepares all five packages and the authoring pack for 0.4.0, adding `flow-particles`, `model` and `phase` tracks. See the [three.js gallery](fixtures/visual/gallery-three/README.md). Authored files stay at 0.2.0. Compiled output advances from 0.4.0 to 0.5.0. Use a matching compiler and player, and rebuild older publications from their project files. Both releases await versioning and publication. Follow the [two-step release instructions](.changeset/README.md) to keep the 0.3.0 and 0.4.0 Changesets separate.

See [current status](docs/STATUS.md), the [V3 plan](docs/m2-v3.md) and the [roadmap](docs/ROADMAP.md).
