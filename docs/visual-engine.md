# M2 — Visual Engine

Updated 2026-12-23. [V4](m2-v4.md) closed M2. See the [M2 index](m2-visual.md)
and [roadmap](ROADMAP.md) for the delivery sequence.

The goal is to take MapBard's published stories from "correct but plain" to
newsroom-grade: a real basemap, terrain and depth, cinematic camera motion,
animated data, 3D, and a deliberate typographic layout. All of it stays
open-source, deterministic and checkable.

## Why: the current output

These findings describe the original page. See the [current story](../examples/projects/potomac/README.md) for the redesigned comparison.

The product owner scored the Stage 1 Potomac page below 60/100. A browser review
on 2026-10-20 confirmed these concrete problems:

- **No basemap.** A flat green ground with faint state outlines and a river
  line gives no sense of place.
- **The encoding hides the story.** A three-class equal-interval colour scale
  over 580–23,600 ft³/s puts all three 2025 values in the lightest class. The
  roughly 90% drop, which is the whole point, is visible only in the text.
- **Static, step-triggered scenes.** There are cuts between identical cameras,
  with no motion, no data transition and no sense of travel along the river.
- **Layout collisions.** The narrative card covers the Hancock gauge, and the
  legend overlaps the card.
- **Raw labels.** The legend title is the internal ID `daily-discharge` and
  units read `ft^3/s`.
- **No depth or atmosphere.** There is no terrain, sky, lighting or 3D, so
  everything reads as a 2010-era web map.

## Quality bar

Each scene and story is scored out of 100. Flagship stories need **≥ 85**.

| Area                         | Points | What "excellent" means                                                                                  |
| ---------------------------- | -----: | ------------------------------------------------------------------------------------------------------- |
| Sense of place               |     15 | Fitting basemap, terrain/hillshade where relief matters, readable labels that don't fight the data      |
| Encoding clarity and honesty |     20 | The story's key contrast is visible at a glance; scales consistent across compared scenes; critic clean |
| Motion and camera            |     15 | Purposeful camera travel and data transitions tied to scroll; smooth 60 fps; reduced-motion fallback    |
| Attention and annotation     |     15 | Reader's eye lands on the right feature: callouts, halos, spotlight; no occlusion                       |
| Typography and layout        |     15 | Deliberate type scale, layout template fits the story, mobile-first, no collisions                      |
| Depth and atmosphere         |     10 | Lighting, sky/fog, 3D used where it adds meaning                                                        |
| Performance and polish       |     10 | Fast first paint, loading states, no console errors, works on a mid-range laptop and phone              |

## Rendering architecture

All map tiers in a view share one MapLibre WebGL2 context, so depth, terrain and label
ordering compose correctly. The [V4 comparison plan](m2-v4.md#13a--lead-architecture-decision)
allows a second live context only while two flat synchronized views are active.
Swipe and fixed small multiples share one map context. The compiled spec stays renderer-agnostic. The
compiler picks a backend per resolved layer, and the published page loads only
the tiers that its story uses.

```
 story.json ──compile──▶ compiled spec (techniques, scales, tracks, backends)
                                │
                     player (TypeScript, IIFE chunks)
   ┌──────────────┬─────────────┴───────────┬────────────────────┬──────────────┐
   │ Tier 0       │ Tier 1                  │ Tier 2             │ Overlay      │
   │ MapLibre 6   │ deck.gl 9 (interleaved) │ three.js custom    │ HTML/SVG     │
   │ basemap,     │ arcs, trips             │ layer for flow     │ cards,       │
   │ terrain,     │                         │ particles and      │ callouts,    │
   │ symbols, 3D  │                         │ GLB models         │ legends,     │
   │ columns      │                         │                    │ charts       │
   └──────────────┴─────────────────────────┴────────────────────┴──────────────┘
```

| Tier         | Library (license)                 | Integration                                                                                          |
| ------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0 — Base map | MapLibre GL JS 6.x (BSD-3-Clause) | Provider styles, terrain, globe, sky, fills, lines, symbols, columns, extrusions and hexbins         |
| 1 — Data 3D  | deck.gl 9.x (MIT)                 | Interleaved arcs and timestamped trips share the map context. Both require Mercator without terrain. |
| 2 — Scene 3D | three.js (MIT)                    | A MapLibre custom layer draws flow particles and GLB models in Mercator, with optional terrain.      |
| Overlay      | HTML and SVG                      | Callouts, legends, cards, projected comparison circles and accessible inline charts                  |

**Threebox decision.** The team chose a small three.js custom layer because
the Threebox fork targeted Mapbox GL JS v2 and lacked MapLibre support.
The adapter handles geographic placement and model loading in MapLibre's
existing WebGL2 context.

**Bundle strategy.** Classic IIFE scripts let readers open a publication from
`file://`. The build adds `tier-deck.js`, `tier-three.js`,
`tier-compare.js` and `tier-charts.js` under `vendor/` as needed. Comparisons
and charts each bring their own stylesheet. The [gzip budgets](../packages/knowledge/src/budgets.ts)
are 450 KiB for core including MapLibre and its worker, 400 KiB per optional
script except 200 KiB for three.js, and 1,200 KiB combined.

## Motion model: scroll-driven tracks

The player evaluates **progress-driven tracks**. Each scene exposes scroll
progress `p ∈ [0, 1]`. The compiler resolves authored motion into typed tracks.

- **Camera tracks** interpolate center, zoom, pitch and bearing. Presets
  include `orbit`, `fly-along`, `reveal-from-overview` and `push-in`.
- **Layer tracks** control opacity, line reveal, highlight, growth, morph,
  trail and phase. For example, the Potomac morph carries the 2024 column
  heights into 2025 on a common scale. The comparison follows in its own
  scene with static marks.
- **Modes:** `scrub` (tied to scroll), `play` (triggered timeline with duration),
  `loop` (ambient: particles, orbit, pulse) or `step` (instant final state).
  Every track declares its final state.

### Defaults and configuration

The defaults are decided: **the camera scrubs with scroll, data transitions
play once when triggered, and ambient effects loop.** Every part of that can be
overridden. Settings cascade from most general to most specific, and the most
specific one wins:

1. Built-in defaults.
2. Story-wide `motion` in `mapbard.json`.
3. Named presets in `motionPresets`, reusable across scenes. Later they can be
   distributed as files through the independent community platform.
4. Scene-level `motion` in `story.json`.
5. Per-track overrides on a camera, layer or annotation.

| Setting              | Meaning                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `mode`               | `scrub`, `play`, `loop` or `step`, per track type (`camera`, `data`, `ambient`, `annotation`)                                 |
| `easing`             | Named (`linear`, `ease-in-out`, `expo-out`, …), `cubic-bezier(…)` or `spring(stiffness, damping)`                             |
| `durationMs`         | For `play`/`loop`, in ms                                                                                                      |
| `delayMs`, `stagger` | Offset tracks (`delayMs`); `stagger` (`delayMs`, `order`) starts each feature of a play or loop layer track one after another |
| `scrollLength`       | Viewport heights the card rests while `p` runs 0 → 1, so long camera flights get more scroll                                  |
| `range`              | The progress window `[start, end]` a track occupies, so tracks can be sequenced inside one scene                              |
| `trigger`            | When a scene becomes active in the one-viewport transit between cards (`top`, `center`, fraction)                             |
| `keyframes`          | Explicit camera or property keyframes at progress positions, which take precedence over presets                               |
| `reducedMotion`      | `step` (default), `shorten` (fast cross-fades) or `keep`, honouring `prefers-reduced-motion`                                  |

Short form: `"camera": {"preset": "fly-along", "feature":
"<sourceId>/<featureId>", "pitch": 60}` (for example
`"potomac-river-context/mdimap-132"`; `fly-along` also takes a list of line
features in travel order). Each scene section is `scrollLength` + 1 viewports
tall: its card rests for `scrollLength` viewports (p = 0 to 1), and the extra
viewport is the transit in which the outgoing card leaves, the incoming card
arrives, the active scene switches at `trigger` and the camera hands over.
Full control: explicit `keyframes` plus any setting above. Readers always get
a pause control for looping animation (WCAG 2.2.2). The M5 workbench will
capture keyframes from the live map. The critic warns about motion that hides content, such as a camera flight that
outruns its narration.

## Technique catalog v1

This catalog includes design targets. Check `mapbard --json capabilities` for
the installed build's supported techniques, backends, layouts and feature IDs.
Each implemented technique needs a contract, compiler diagnostics, a renderer,
a reader-facing key where applicable, a screenshot test and authoring guidance.

### Base map and context (Tier 0)

| Technique             | Notes                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Basemap presets       | OpenFreeMap `positron`, `dark`, `liberty`, `bright`, `fiord`; VersaTiles `colorful` and its other styles; custom style URL. M1 delivers loading; M2 adds theming |
| Theme-tinted basemap  | Recolour provider style layers from theme tokens (water, land, roads, labels) so data colours pop; label density `full/minimal/off`                              |
| Terrain and hillshade | Mapterhorn or AWS Terrarium DEM (keyless, attribution required); per-scene exaggeration track                                                                    |
| Globe and atmosphere  | Globe projection for global/continental stories; sky, fog, horizon blend                                                                                         |
| 3D buildings          | `fill-extrusion` from OpenMapTiles `building` layer (OpenFreeMap includes it), with theme colours and lighting                                                   |
| Spotlight / mask      | Dim everything outside a focus geometry or radius; animated in/out                                                                                               |
| Locator inset         | Small overview map showing the current extent                                                                                                                    |

### Thematic encodings (Tiers 0–1)

| Technique            | Notes                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Choropleth           | quantile / natural breaks (Jenks) / equal / manual breaks; sequential and diverging (midpoint required)                          |
| Bivariate choropleth | 3×3 with square legend                                                                                                           |
| Proportional symbols | sqrt-area scaling, nested-circle legend, overlap ordering                                                                        |
| Change symbols       | before → after dumbbell/arrow glyphs, signed delta colour (diverging), percent-change labels; first-class for comparison stories |
| 3D columns           | MapLibre columns at points with linear height and animated growth                                                                |
| Extruded polygons    | 3D choropleth; critic requires normalized/intensive attribute or explicit override                                               |
| Hexbin               | Compiler-generated cells displayed by MapLibre                                                                                   |
| Heatmap              | Density with documented bandwidth                                                                                                |
| Dot density          | Generated dots per unit with disclosed dot value                                                                                 |
| Contours / isolines  | deck.gl `ContourLayer` from points                                                                                               |

### Lines, flows and movement (Tiers 1–2)

| Technique            | Notes                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Animated line reveal | Draw-on along a path, driven by progress                                                 |
| Flow particles       | Density encodes a value along the path. Speed and direction are illustrative (three.js). |
| Arcs / great circles | OD flows with width/colour by volume (`ArcLayer`, `GreatCircleLayer`)                    |
| Trips                | Animated trails over time (`TripsLayer`)                                                 |
| Glowing paths        | Bloom-style emphasis for the narrative's focal route                                     |

### 3D objects (Tier 2)

glTF/GLB models, 3D text labels, pulsing beacons and lights/shadows for model
scenes. Models come from the asset library below.

### Asset library

Models, icons, textures, themes, palettes and motion presets are all
**assets**. A story references them the same way wherever they come from:

| Source       | Reference form              | Notes                                                                                                                                                                                                                                                                                                                      |
| ------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starter pack | `builtin:<id>`              | A curated set of free models and icons in a separate package (`@mapbard/assets-starter`) so the CLI stays small. Only CC0 sources such as Kenney, Poly Haven and CC0 items from Smithsonian Open Access (Quaternius moved to a no-redistribution licence on 2026-08-28); each asset's license is verified when it is added |
| Author's own | `./assets/…` (project path) | Registered with `mapbard add`; licence and credit fields are required                                                                                                                                                                                                                                                      |
| Community    | Local file after download   | A separate platform may distribute permitted assets. Register them locally with licence and attribution. A hosted resolver is outside the package plan.                                                                                                                                                                    |

- **Licence metadata is mandatory** for every asset. `build` writes the credits
  into the story, and `check` rejects assets with an unknown licence.
- **Builds copy assets locally,** so stories stay portable and offline-capable.
  Keep the distribution version in the asset receipt and verify the local content hash.
- **Budgets:** `check` warns about models over a size or triangle limit and
  suggests compressing them (glTF with Draco/meshopt compression).

### Comparison

Use [swipe](../examples/projects/potomac/story.json) to compare two dates
at the same point. The divider clips two sets of projected SVG circles over
one WebGL2 map. Both dates use the same projection even as terrain settles.
Only marks inside their own clip respond. Moving the divider leaves the
camera and chart values unchanged. Swipe can use an online provider and terrain.

Synchronized maps and small multiples require flat local context
(`basemap.provider` set to `none`). Put anchored callouts and media in
swipe or a separate scene with one projection.

| Mode              | Reader action                             | Rendering cost                                                                                    |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `synced`          | Pan or zoom either pane, then reset both. | A second live MapLibre context exists for this scene. One controller updates both cameras.        |
| `small-multiples` | Scan two to four equal fixed panels.      | One map renders local context. Canvas copies share its extent, with separate SVG marks per panel. |

Comparisons and linked charts require a static top-down Mercator scene.
Use `graduated-symbol` points with a single zero-based area scale. Only
constant point, line or fill layers can supply additional context. Keep
filters, authored controls, camera moves and layer animation in separate
scenes. The [compiler](../packages/core/src/compile/views.ts) checks each
series against the same quantity, unit, measurement level and denominator.
Across distinct sources it pairs feature IDs only after checking the common
identifier field and matching coordinates. Missing observations fail validation.

### Attention and annotation (Overlay)

Callouts with leader lines and collision-aware placement (never covering their
target or the card), feature halos/glow, pulse markers, region outline draw-on,
brackets across features, bound value labels (M3), auto scale bar and north
arrow when bearing ≠ 0, and legends generated per technique (ramps, classes,
nested circles, bivariate squares, column height keys).

### Media and charts

Media can appear in a panel or at a map feature. The catalog also proposes a full-bleed media intro. For linked observations,
the [comparison gallery](../fixtures/visual/gallery-comparison/README.md)
pairs grouped bars with swipe, two-endpoint slopes with synchronized maps,
and an ordered sparkline with fixed panels. The sparkline needs at least
three series and a label explaining the order. A chart can also stand alone.

Each HTML row contains exact readings alongside SVG marks. Focus or hover
to locate a site, press Enter or tap to pin it, and use Escape to clear.
A tap on a visible map circle links back to the same row. Series follow
the declared layer order, with the same order on the map and chart.

## Layouts, themes and typography

- **Layout templates.** Alongside `sidecar`, `overlay-cards` and `full-bleed`,
  `split` reserves half the desktop width for text and charts. At widths
  through 640 CSS pixels the card becomes a 42vh bottom sheet and a pair
  of synchronized maps stacks vertically. [Chapter](../fixtures/visual/gallery-chapter/README.md)
  introduces each act with a separate title stop before the sidecar scene.
- **Theme presets:** `editorial-light`, `night`, `atlas` (warm paper),
  `newsroom` (high contrast). Tokens cover palette, ramps, type scale, card
  style and basemap tint.
- **Fonts:** open-licensed (OFL) families bundled locally for offline builds.
  Basemap label glyphs come from the provider.
- **Card placement:** the layout engine reserves the card's screen rectangle,
  and camera framing (`fitBounds` padding) keeps targets out of it.

## Honest-cartography critic

These are rules in `@mapbard/knowledge`, run by `mapbard check`. Each yields a
diagnostic with a remedy:

- **Story contrast hidden:** features the narration compares fall in the same
  class or within a small colour distance. Suggest change symbols, quantiles or
  manual breaks.
- **Extrusion of an extensive quantity** without normalization.
- **Diverging scale without a meaningful midpoint;** truncated or non-zero
  baseline for columns/bars.
- **Inconsistent scales** across scenes that compare the same attribute.
- **Occlusion:** annotation targets or focus features under a card, legend or
  another annotation (checked with projected coordinates in the visual QA run).
- **Raw identifiers** in user-facing text, and unformatted units (`ft^3/s` →
  ft³/s).
- **Colour accessibility:** palette contrast against the basemap, and
  colour-blind-safe categorical sets.

## Visual QA pipeline

`mapbard check --visual` runs the published story in headless Chromium through
Playwright (Apache-2.0). Captures use SwiftShader. Check the reported WebGL
renderer before interpreting separate frame measurements.

- Capture each scene at progress 0, 0.5 and 1 at desktop (1440×900) and
  phone (390×844). Include divider positions at 0%, 50% and 100%, a selected
  chart row and each chapter title where applicable. [Visual QA](m2-v4/3.3A.md)
  checks symbols only inside their panel's clip.
- **Golden screenshots** per showcase story, with perceptual-diff tolerance;
  updated deliberately with `--update`.
- **Runtime checks:** no console errors, the expected network hosts only
  (none for `--offline`), occlusion via DOM rects vs projected targets, FPS
  sample during camera tracks, and JS/data size budgets.
- Agents can read the contact sheet to self-critique, which is advisory only.
  Deterministic rules decide pass/fail.

## Acceptance demo: Potomac, redesigned

1. The camera flies from Hancock to Little Falls. The 2024 columns encode
   daily mean discharge. Particle density uses the nearest gauge along the
   path. Travel speed and reach assignment are illustrative.
2. The 2025 columns shrink and the particles thin. Translucent 2024 columns
   preserve the comparison.
3. Swipe and grouped bars keep both readings available. At Point of Rocks,
   compare 23,600 ft³/s on 2024-10-01 with 2,020 ft³/s on 2025-10-01.
4. The camera moves to Little Falls for the limits on interpretation.
5. A top-down view returns to all three stations with area-scaled change symbols.

The [data oracle](../fixtures/potomac-change/method-case.json) records the
two source dates. Narrative bindings remain M3 work.

## Delivery slices

| Slice                  | Contents                                                                                                                                                                    | Done when                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| V1 (closed 2026-10-23) | Tier-0 polish: theming/tint, terrain, globe, sky; progress-driven motion and camera tracks; layouts/themes; legends and callout engine; visual QA pipeline and critic rules | Potomac with terrain, motion and fixed encoding scores ≥ 75; QA runs in CI       |
| V2                     | MapLibre columns, extrusions, change symbols and hexbins, deck.gl arcs and trips                                                                                            | Potomac columns and transitions, one flows example, budgets met                  |
| V3                     | Tier 2 three.js adapter, flow particles, glTF models and lighting                                                                                                           | Potomac particles, a model scene, 60 fps on the reference laptop                 |
| V4                     | Swipe, synchronized maps, small multiples, linked charts, split and chapter                                                                                                 | [Acceptance matrix](m2-v4.md#v4-is-done-when) including both Potomac scores ≥ 85 |

## Reliable tiles

An online story declares its hosts in `verification.json`. When the configured
providers fail, readers retain local context, observations and credits with
a visible notice. Use `check --visual --network unavailable` to test that path.
`build --offline` removes online basemaps and terrain altogether. It makes
a local publication with zero network requests. Include local context layers
so the reader can still recognize the geography. Neither mode compensates for
a disabled WebGL2 context or missing required scripts.

## Open questions

- Imagery basemap: keyless, openly licensed satellite imagery is limited (for
  example EOX Sentinel-2 cloudless 2016 is CC BY 4.0, while later years are
  non-commercial). Verify the terms before adding a preset.
- Starter pack contents: which 20–40 models and icons give the most storytelling
  range (landmarks, vehicles, infrastructure, nature, people markers)?
