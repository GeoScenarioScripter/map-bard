# mapbard

Build static, scrollable map stories from plain project files. MapBard profiles
geographic sources, checks the story against them, previews changes, and
publishes a site that can use free online basemaps or run fully offline.

## Install

Requires Node.js 20 or later. Use `npx mapbard` without installing globally, or
run `npm install --global mapbard` to get the `mapbard` command.

## Quick start

```sh
npx mapbard init my-story
npx mapbard --project my-story add ./data.geojson --id places --attribution "Data source"
npx mapbard --project my-story inspect places
```

Edit the generated `my-story/mapbard.json` and `my-story/story.json` to describe
your data and scenes. Then validate and build the story.

```sh
npx mapbard --project my-story lock
npx mapbard --project my-story check
npx mapbard --project my-story preview --open
npx mapbard --project my-story build
```

`preview` runs until you stop it. The build writes `my-story/out/index.html` and
`verification.json`. Add `--offline` to `build` to remove online sources and
make a publication with no network requests.

`npx mapbard capabilities` lists the techniques, themes, layouts, camera
presets, motion modes and easings that the project format accepts, and
whether visual checks can run on this machine. V4 adds `split` and `chapter`
to `sidecar`, `overlay-cards` and `full-bleed`.

## Techniques and compatibility

The 0.6.0 CLI and bundled authoring pack support 0.2.0 and 0.3.0 projects and emit compiled spec 0.7.0. Check `mapbard --json capabilities` on your installation. The `result.techniqueBackends` map identifies the renderer for each technique.

| Backend    | Techniques and constraints                                           |
| ---------- | -------------------------------------------------------------------- |
| `maplibre` | Includes columns, normalized extrusions, change symbols and hexbins. |
| `deck`     | Arcs and timestamped trips require Mercator without terrain.         |
| `three`    | `flow-particles` and `model` require Mercator and support terrain.   |

For `flow-particles`, bind density to observations and specify how they apply to reaches along the line. Describe the assumptions in the story. Speed is illustrative.

For `model`, register a local, self-contained GLB with `add`, supplying `--attribution`, `--license CC0-1.0` and `--url` for the model's source. Reference the asset by ID on a `model` layer backed by point features. You can bind named parts to dimensions in metres.

The `phase` track controls particle travel or rotation of parts with a spin axis.

## Verify a claim

Use `mapbard init my-story --format 0.3.0` for new evidence projects, or
`mapbard migrate old-story my-story --to 0.3.0` for a 0.2.0 project.
Define a calculation in `story.json` and bind its ID in a scene, for
example `{{bind:point-of-rocks-change}}`. Review the sources before running
`lock` to refresh derived results. In the project directory, run
`mapbard explain point-of-rocks-change` for the inputs and formula or
`mapbard --json audit --visual` for the scorecard and browser checks.

`check --mode schema-only` rejects bindings and calculations.
`evidence-only` adds calculations and literal checks, `static` adds
the critic, and `full` (default) also permits `--visual`.

## Compare observations

Look for `comparison.swipe`, `comparison.synced`, `comparison.small-multiples` and
`chart.bar`, `chart.slope`, `chart.sparkline` in `result.capabilities`. These
were introduced in compiled spec 0.6.0. A scene can use a comparison, a chart or both.
With both, list the chart's layers in the same order as the panels. Use
graduated points on a shared zero-based size scale. Give each observation
a distinct label and match sites by feature ID, identifier and location.

Swipe supports an online basemap and terrain. Synchronized maps and small
multiples require flat local context with `basemap.provider` set to `none`.
Keep a local reference layer, such as a river line, so readers can place
the observations offline. For the working projects and keyboard controls,
see the [comparison galleries](https://github.com/GeoScenarioScripter/map-bard#try-the-comparison-galleries).

## Check the page visually

```sh
npx mapbard --project my-story check --visual
```

`check --visual` runs `check`, builds the story into
`my-story/.mapbard-visual/build/` and opens it in headless Chromium at desktop
and phone sizes. It reports panels or controls covering map targets, symbols,
models or callouts, callouts that overlap or leave the screen, console errors, and
requests from an offline build as `VISUAL_*` diagnostics. Each camera move is
also sampled along its path. For linked scenes, inspect the divider endpoints,
selected rows and any chapter title stops in the captures. The CLI writes
`contact-sheet.png` and `report.json` to
`.mapbard-visual/captures/`. Checks leave the authored files and lockfile unchanged.

| Option                                                       | Effect                                                                                                                                 |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `--network offline` (default), `stub`, `live`, `unavailable` | Offline build, online build with stubbed tiles, real tile hosts or every tile host failing to test the basemap notice and local layers |
| `--update`                                                   | Write the captures to `goldens/` with a measured noise tolerance. Later offline runs compare against them                              |
| `--frames`                                                   | Report p95 and p99 frame intervals while the story scrolls                                                                             |
| `--fail-on-warnings`                                         | Treat warnings as errors                                                                                                               |

It needs Google Chrome, Playwright's Chromium (`npx playwright install
chromium`), or `MAPBARD_CHROME_PATH` pointing to a Chrome or Chromium
executable. Without one the CLI reports `VISUAL_BROWSER_MISSING`. `build` and
`check --visual` also report the page's JavaScript size against its budgets
(gzip limits of 450 KiB for core, 400 KiB each for deck.gl, comparisons and charts, 200 KiB for three.js and 1,200 KiB for core and tiers together) as `BUDGET_EXCEEDED` warnings.

Frame reports include the browser version and actual WebGL renderer. A default
headless browser can still use SwiftShader. Those intervals include software
rasterization and do not establish hardware performance. To measure an installed
browser on its default GPU path, set `MAPBARD_CHROME_PATH` to its executable.
Screenshots continue to force SwiftShader for consistent golden comparisons.

## Use with a coding agent

The npm package includes the versioned MapBard authoring skill. Install it into
your project before asking your agent to edit the story.

```sh
npx mapbard --project my-story skill install --codex
# Or, for Claude Code:
npx mapbard --project my-story skill install --claude
```

`--codex` writes `my-story/skills/mapbard/` and adds a reference to
`my-story/AGENTS.md`. `--claude` writes `my-story/.claude/skills/mapbard/`.
Then give your agent the source data, attribution, and story intent. Ask it to
follow the installed skill and run `inspect`, `lock`, `check`, `check --visual`,
`preview`, and `build`. The CLI does not call an AI model.

## What is included

- Commands to initialize projects, register and inspect sources, validate,
  check the rendered page, preview, build, and migrate older projects.
- Themes, layouts with a phone bottom sheet, terrain with hillshade and sky,
  scroll-driven camera and layer motion, and collision-aware callouts.
- JSON output with diagnostics for scripts and coding agents (`--json`).
- A versioned authoring guide for coding agents.

Bare `init` defaults to 0.2.0. Programmatic integrations can use the
separate [`@mapbard/schema`](https://www.npmjs.com/package/@mapbard/schema),
[`@mapbard/core`](https://www.npmjs.com/package/@mapbard/core),
[`@mapbard/knowledge`](https://www.npmjs.com/package/@mapbard/knowledge), and
[`@mapbard/renderer`](https://www.npmjs.com/package/@mapbard/renderer) packages.
See the [project quickstart](https://github.com/GeoScenarioScripter/map-bard#five-minute-quickstart)
for a complete example. MIT licensed.
