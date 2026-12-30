# MapBard — Status

**Updated 2026-12-30. [M2 — Visual Engine](visual-engine.md) is complete.
The [community platform](community-hub.md) lives in its own `mapbard-hub` repository. The package retains its own release cycle. Offline paper evaluation is active. Live runs remain on hold.
[M3 — Evidence-bound narration](experiment-readiness.md) passed [Stage 1](m3-eval/1.4A.md#handoff) on `codex/m3-product` with the owner's hardware exception. The 0.6.0 tarballs are frozen locally. [Stage 2](m3-eval/2.2A.md) passed locally on `codex/m3-benchmarks`. [Wave 3.1](m3-eval/decisions.md#wave-31) passed locally. [Wave 3.2](m3-eval/3.2A.md) completed the pilot with 0/25 usable publications. [P5](m3-eval/3.4A.md) completed 25 cells with six offline browser passes. [P6](m3-eval/3.5A.md) passed all 25 offline browser checks. The [workspace replay](m3-eval/3.6A.md) cleared the 41 draft alerts. [Wave 3.7](m3-eval/3.7A.md) and [Wave 3.8](m3-eval/3.8A.md) closed after three fresh inspections and 260 Ubuntu visual comparisons passed. [Wave 3.9](m3-eval/3.9A.md) froze 0.6.1 locally and prepared P7 without spending pilot quota. [Wave 3.10](m3-eval/3.10A.md) halted P7 after five worker faults in the first period. [Wave 3.11](m3-eval/wave-3.11.md) froze the local 0.6.2 candidate and revised the evaluation design. Stage 3 remains open.
[V4](m2-v4.md) Stages 1 and [2](m2-v4/2.3A.md)
and Waves [3.1](m2-v4.md#wave-31--three-parallel-implementations), [3.2](m2-v4/3.2A.md)
and [3.3](m2-v4/wave-3.3.md) are integrated on `main`. Both live sweeps passed on retry.
[Wave 4.1](m2-v4/wave-4.1.md), [Wave 4.2](m2-v4/4.2A.md) and
[Wave 4.3](m2-v4/wave-4.3.md) are integrated on `main` through `9b44962`.
[Wave 4.4](m2-v4/4.4A.md) closed M2 on 2026-12-23. The local
[144 Hz repeat](m2-v4/4.4A.md#hardware-timing) passed. All 12 [remote jobs](m2-v4/4.4A.md#final-ci)
passed on `e4e4c0f`, including the synchronized resize test and 244 Linux
visual comparisons. The owner [confirmed both fixes and scored
both themes 88/100](m2-scoring.md#v4-review--wave-42).
The [0.5.0 release](m2-v4/4.4A.md#npm-release) covers the CLI and all four libraries.
The prototypes remain on separate branches.
Earlier [M2 waves](m2-visual.md) 1–4 are complete;
V1 closed on 2026-10-23: the owner
[scored](m2-scoring.md#owners-scores-and-named-defects) both Potomac
variants 77/100 (target ≥ 75), and the pushed CI run passed on three OSes,
with both `visual` jobs matching the Linux goldens exactly. The V1 npm releases were
0.2.1 for `mapbard` and `@mapbard/renderer` (the `file://` worker fix)
and 0.2.0 for the other packages. V2's detailed plan is in
[m2-visual.md](m2-visual.md#v2--3d-data-change-and-flows); the owner settled
its decisions, step 5.0 (spike) has run, the owner confirmed its
[backend table](m2-visual.md#50-results-2026-10-23), and step 5.1 (the
foundation: compiled 0.4.0, tier loading, altitude projection) and step
5.2 (M: MapLibre 3D and change; N: deck.gl tier, arcs and trips) and
step 5.3 (O: Potomac V2; P: the migration-flows example) are done.
Step 5.4 review fixes improve ghost contrast, phone column legibility and
flight framing. Step 5.5 preparation is complete: the 0.3.0 skill pack, backend capability
listing, READMEs and all-five-package Changeset are prepared. The owner
scored both V2 variants 86/100 on 2026-11-09; hardware frame probes meet
the 16.7 ms target, and both final live sweeps have zero findings after
fixing idle recovery. V2 closed on 2026-11-09: the authorized push passed
all eight jobs in [CI run 42571212244](https://github.com/GeoScenarioScripter/map-bard/actions/runs/42571212244),
including exact matches for all 126 committed Linux goldens. V3 closed on 2026-12-21.
Its execution plan is [m2-v3.md](m2-v3.md) (stages → waves →
sessions). Stage 1 spikes are complete. The owner [approved the decisions](m2-v3.md#owner-review)
and [Stage 2](m2-v3/stage-2.md#wave-22-as-built) passed on the local
integration branch. [Wave 3.1](m2-v3/stage-3.md#wave-31-as-built) passed locally.
[Wave 3.2](m2-v3/stage-3.md#wave-32-as-built) is integrated locally.
The owner accepted the Stage 3 timings on 2026-12-19 and approved the
credited USWTDB subset. [Wave 4.1](m2-v3/stage-4.md#wave-41-integration)
passed locally. [Wave 4.2](m2-v3/stage-4.md#wave-42-visual-checks)
passed local checks. The owner [accepted both variants](m2-scoring.md)
at 88/100 each on 2026-12-21. [Wave 4.3](m2-v3/stage-4.md#wave-43-integration)
passed locally. [All ten CI jobs](m2-v3/stage-4.md#remote-ci) passed after
an Ubuntu rerun on the same commit. The owner requested
[0.4.0 on npm](m2-v3/stage-4.md#npm-release) as `latest` for all five packages.
Version 0.3.0 is an intermediate local step.** [M1](m1-cli.md) is complete. The owner deferred the fresh Claude
Code trial beyond M1. See the [roadmap](ROADMAP.md).

## What works today

- [Wave 3.11](m3-eval/wave-3.11.md) adds optional blinded publication on 0.6.2 and verifies 175 primary diagnostic pairs. The 24 unseen task clusters (`T6, T9, T10–T31`, 31 tasks / 379 manifested files / 341 claims), reader scenes, expert scroll strips and statistical scripts are available locally. The ten-model matrix plans 3,906 runs, 1,302 first-repeat revisions and 1,240 crossed expert specimens (87.5% paired-normal planning sensitivity at 0.8 SD, $\alpha = 0.05/4$). The [31-task offline R rehearsal](m3-eval/3.11C-analysis.md#31-task-rehearsal) produced all 17 primary tests with estimable p-values and passed 50/50 EOR resamples.

- [Wave 3.10](m3-eval/3.10A.md) verified neutral qualification on 0.6.1. The harness records the CLI HTTPS recovery notice, waits for child closure on cancellation and preserves neutral fixture bytes across Windows checkouts.

- [Wave 3.9](m3-eval/3.9A.md) pins the local 0.6.1 consumer and v2 brief for archived P7 runs. All 120 expected diagnostic codes passed strict validation with no findings on controls. The harness verifies historical P6 prompts and can dry-run all six model slots offline.

- The [World atlas](../examples/atlas/README.md) collects ten real-world projects in 40 scenes with an illustrated offline gallery and 78 evidence calculations. The reef and electricity access charts trigger phone length warnings. All chart values fit at 390 × 844, and the source notes scroll.

- [Development layout rehearsal](m3-eval/3.8A.md) pairs 12 offline stories across three tasks. Column layouts dock phone sheets through 640 px. Over-map layouts keep inset cards. Inspection distinguishes single and dual scales, verifies both unit systems in the rehearsal and blocks rehearsal keys from scoring.

- [Post-P6 workspace changes](m3-eval/3.6A.md) check metadata against locked source notices, distinguish counted rows from missing measurements and screen review frames for repeated layout cues before scoring.

- [Replacement pilots](m3-eval/3.3A.md) support separate qualification, deadline tracking and per-slot matrices. The [single revised capacity trial](m3-eval/3.4A.md#separate-capacity-measurement) submitted and passed offline browser checks. [P6](m3-eval/3.5A.md) adds verified per-arm syntax references, a larger transcript, a private capture gallery and source review of number alerts.

- [Isolated authoring and evaluation](m3-eval/3.1A.md), [blind review, offline reader instruments and synthetic analysis](m3-eval/3.1B.md) have passed local rehearsals. No confirmatory data or protocol tag yet.

- The [Stage 2 benchmark](m3-eval/decisions.md#wave-21) covers nine tasks with hidden scoring and revisions, plus 120 paired defects covering all 44 diagnostic codes.

- The M3 branch [defines 0.3 project and lock contracts](m3-eval/1.1A.md).
  The compiler and player now agree on 0.7.0. Existing projects keep their authored formats.
  The libraries support [seven operations](m3-eval/1.2B.md), [scenario checks](m3-eval/1.2A.md)
  and [offline evidence](m3-eval/1.2C.md) on four text surfaces.
  [CLI checks, audit and explanation](m3-eval/1.3A.md) are available for the
  [two Potomac editions and evidence gallery](m3-eval/1.3B.md).
- MapBard 0.5.0 builds emit compiled 0.6.0 and retain authored and lock format
  0.2.0. Schema, compiler and CLI validate comparison, linked chart and chapter
  references. The [contract handoff](m2-v4/2.1A.md) records supported inputs and test data.
  [Wave 2.2](m2-v4/wave-2.2.md) adds zero-based linked scales, exact chart text,
  critic checks and a per-scene lifecycle for optional comparison and chart scripts.
  [Wave 2.3](m2-v4/2.3A.md) checks all view modes against a locked fixture and
  links adapter symbols to verified feature IDs, including property IDs.
  Public builds include only the required feature scripts and styles.
  The [Wave 4.4 browser test](m2-v4/4.4A.md#local-verification) checks
  synchronized projections after resize and revisit on desktop and phone viewports. Try
  [swipe, synchronized views and small multiples](../fixtures/visual/gallery-comparison/README.md)
  with linked charts in a split layout, or [chapter stops](../fixtures/visual/gallery-chapter/README.md).
  Visual QA checks visible marks per panel, divider positions, pins and chapter titles.
- V3 on `codex/v3-acceptance` registers self-contained local CC0-1.0 GLBs
  through `mapbard add` with `--attribution`, `--license` and `--url`.
  The 0.2.0 lock records hashes and model profiles. Compilation checks
  freshness, references and budgets. Unused models add no GLB payload,
  credit or tier. Both `flow-particles` and `model` compile and draw through
  the optional three.js IIFE. The CLI lists both along with `motion.phase`.
  Particles encode gauge readings through density and share slots across
  comparisons. Instanced models use physical dimensions in metres, theme
  lighting and optional rotating parts. Both support Mercator terrain,
  deterministic capture, legends and critic warnings. The procedural CC0
  [turbine](../examples/assets/README.md) includes rebuild instructions.
  The [synthetic gallery](../fixtures/visual/gallery-three/README.md) has
  18 Linux goldens. Visual QA and callout placement use the projected
  bounds of visible models. `node scripts/three-probe.mjs` compares the
  animated workloads with blank-page frame intervals.
- [Potomac atlas](../examples/projects/potomac/README.md) and
  [night](../examples/projects/potomac-night/README.md) animate discharge
  density and column height together. On the V4 integration branch, both now let readers
  compare the same station across two dates using a swipe divider and linked bars.
  [Allegheny Front](../examples/projects/allegheny-front/README.md)
  compares three credited USWTDB records at a common ground scale with
  100 m reference rings. All three projects build online and offline.

- `@mapbard/schema`: strict Zod contracts for project 0.1, GeoNarrative 0.1,
  design, compiled spec and diagnostics.
- `@mapbard/core`: load and validate a project with source hashes; compile it
  to a resolved spec (equal-interval, quantile, natural-breaks and manual
  color classes; category and size scales; shared color and size scales;
  legend titles and display units; resolved theme and layout; callouts with
  target symbol radii; motion tracks from authored `motion`, `motionPresets`
  and the presets `reveal-from-overview`, `push-in`, `orbit` and `fly-along`,
  with per-feature `stagger` and callout fade tracks;
  controls, capability diagnostics), a static critic (`critiqueProject`);
  ingest/profiling helpers in
  `inspect/`. Format 0.2 loads from `mapbard.json` and `story.json`, with text
  hashes and profiles in `mapbard.lock.json`; 0.1 projects migrate into a new
  directory without changing the source.
- `@mapbard/renderer`: compiled publication (MapLibre 6.1 player and local IIFE
  worker) that runs from `file://`, with stale-input rejection, safe asset
  paths, online style fallback, terrain and offline mode. Styles are
  token-driven (generated `theme.css`, bundled OFL Inter and Source Serif 4);
  layouts `sidecar`, `overlay-cards` and `full-bleed` with a phone bottom
  sheet, camera padding and responsive zoom; theme-tinted OpenFreeMap and
  VersaTiles styles, hillshade, sky and globe projection. Compiled spec 0.5.0 on the V3 integration branch:
  scroll progress over each card's rest phase drives camera, layer and callout
  tracks (scrub, play, loop, step; staggered features through feature state;
  reduced motion; a pause control for loops). Callouts (label, leader, halo)
  are placed every frame clear of panels, map controls, other callouts and
  symbols, using a grid index for dense point layers; legends per technique,
  graduated circles drawn largest first, scale bars and a north arrow while
  rotated. On phones the camera also keeps clear of the attribution and scale
  bars.
- `@mapbard/knowledge`: capability list, encoding prerequisites, display
  formatters (units, numbers, titles), theme presets (`editorial-light`,
  `night`, `atlas`, `newsroom`), context colours from theme tokens when a
  layer sets none, layout frames, WCAG contrast, six critic rules (raw
  identifiers, caret units, hidden contrast, inconsistent scales, palette
  contrast, and `TEXT_OVERFLOW_LIKELY` for narration that would scroll in
  the phone sheet), size budgets (core JS ≤ 450 KB gzip, all tiers ≤ 1.2 MB)
  and provider catalog for OpenFreeMap, VersaTiles, Mapterhorn and AWS
  Terrarium. Size encodings and shared size scales take `maxRadius`
  (4–48 px, default 16).
- Visual QA: `mapbard check --visual [--network offline|stub|live]
[--fail-on-warnings]` runs `check`, builds into `.mapbard-visual/build/`
  (offline by default) and returns the findings as `VISUAL_*` diagnostics,
  with `report.json` and `contact-sheet.png` in `.mapbard-visual/captures/`.
  It never edits the project or its lockfile. Without a usable Chromium it
  reports `VISUAL_BROWSER_MISSING` (exit 1). `node scripts/visual-qa.mjs
<publication> <out>` runs the same capture on any build. Each scene is
  captured at p = 0, 0.5 and 1 at desktop and phone sizes. A flight sweep
  samples every 0.05 across each moving scrub camera track and tags each
  finding `rest` or `flight`. Symbols and targets passing under panels in
  flight are warnings; everything else is an error. Captures use SwiftShader
  on every OS. The capture also writes a contact sheet and reports console errors, remote requests and occlusion findings
  (panels, map controls, edge clipping, callout overlap, callouts covering
  targets, and point symbols without a callout hidden by panels, controls or
  labels). Offline runs compare each capture with the project's
  `goldens/` (`--update` rewrites them from five runs and sets the
  tolerance from the measured noise); goldens from another platform give
  one non-gating warning. `--network unavailable` aborts every request and
  checks the basemap notice and local layers; stub serves flat terrain; live
  ignores terrain-host 404s. `--frames` reports p95/p99 frame intervals,
  and `build` and `check --visual` report gzip sizes against the budgets.
  The player hides a callout that cannot be placed clear of panels,
  controls and other callouts, and credits each basemap provider once. The compiled page exposes `data-mb-state` and a read-only
  `window.MapBardStory` hook (`symbols()` lists shown point symbols); `seek`
  exists only with `MAPBARD_CAPTURE`. `node scripts/frame-probe.mjs
<publication>` scrolls a story and reports frame intervals.
- `mapbard` CLI: `init`, `add`, `inspect`, `lock`, `check` (and `check --visual`), `build`, `preview`,
  `capabilities`, `schema`, `migrate` and `skill install`, with JSON envelopes.
  `capabilities` lists capability IDs, compiled techniques, themes, layouts,
  motion presets, modes and easings, basemaps, terrain, and whether a
  headless Chromium is available for visual checks.
- The 0.5.0 CLI installs the [0.5.0 authoring pack](../skills/mapbard/SKILL.md)
  for authored format 0.2.0 and compiled spec 0.6.0. It adds a
  [worked USGS comparison](../skills/mapbard/references/linked-views.md).
  The [installed-package test](m2-v4/4.3C.md) checks all 11 guide pages,
  builds six offline stories outside the workspace and opens Potomac
  in Chromium to verify keyboard selection and both readings.
- Both five-scene Potomac stories use the same daily discharge data
  and column scale. The Linux visual matrix covers nine projects with
  244 references, including both V4 galleries and 36 states per river theme.
  `examples/projects/migration-flows` (newsroom, full-bleed, deck.gl
  arcs): the 30 largest 2024 ACS state-to-state flows with margins of
  error, in four scenes. The format 0.1
  `first-slice` project remains as a migration regression fixture.
- A root README has a five-minute human and coding-agent quickstart.
- The 0.5.0 release includes `mapbard`, `@mapbard/core`, `@mapbard/schema`,
  `@mapbard/knowledge` and `@mapbard/renderer`.
  Each has a README, changelog, MIT license, explicit
  published files, exports and Node engine. Changesets, three-OS CI and a
  manual npm release workflow are configured.
- V2 foundation (step 5.1): compiled spec 0.4.0 with a backend
  per layer (`maplibre`, or `deck` for arcs and trips), derived sources,
  height and width scales, `grow`, `morph` and `trail` tracks and a theme
  `light` token. The V2 techniques (column, extrusion, change, hexbin, arc,
  trip) compile and draw (step 5.2, `capabilities` lists
  them). M: columns (24-sided footprints, staggered `grow`), extrusions,
  change symbols (ring and disc, or ghost and solid column; compiled
  change labels as generated callouts), morphs through feature state and
  hexbins (flat or extruded) as MapLibre layers, with callouts on column
  tops, height, change and hexbin legends, theme light for 3D stories and
  the critic rules `DEPTH_UNSEEN` and `ENCODING_AREA_DISTORTED`. N: a
  deck.gl 9.4 tier (`vendor/tier-deck.js`, 240.5 KB gzip, shipped only to
  stories that use it) drawing arcs and trips through an interleaved
  `MapLibreOverlay`, with flow legends, a trip clock, a per-tier 400 KB
  budget warning, and `CAPABILITY_UNSUPPORTED` for deck techniques with
  terrain or globe. Technique galleries: `fixtures/visual/gallery-maplibre`
  and `gallery-deck`, from public-domain data, with Linux goldens.
- V2 checks (2026-11-09): final build, lint and expanded tarball smoke pass.
  All 380 tests pass on Windows (schema 45, knowledge 31, core 128,
  renderer 127, CLI 38, root 10, browser smoke 1), with package tests and
  workers run serially after captures stopped. No timeouts or assertions
  were relaxed. Both final live sweeps have zero findings; additional
  atlas offline, night unavailable and deck-gallery stub sweeps are clean.
  The V2 smoke installed the 0.3.0 skill pack and
  built both a plain story and a deck-tier flow story outside the workspace.
  Changeset status resolves all five packages to 0.3.0. Visual results are
  recorded below. Pushed CI also passes on Linux, macOS and Windows, and
  all five visual jobs pass with 126 exact Linux golden matches. Laptop
  GPU performance is verified; physical-phone performance remains untested.

## Known issues

- [Model qualification](../eval/harness/MODELS.md#pricing-review-on-2026-12-29) remains at 0/10. The host lacks the five provider credentials and M8 needs a verified cache rate. P8 has no slot or authorization. The 144 Hz RTX 4070 check remains deferred.

- [P7 halted](m3-eval/3.10A.md) after repeated WebSocket timeouts and Windows cleanup faults. There are no terminal publications, eligible lint results or blind review frames. Resolve connection delays before a separate cohort. Human blinding, live M1–M10 verification and final owner approval remain open. No protocol tag or Stage 4.

- [P6 failed the zero-false-positive gate](m3-eval/3.5A.md#number-review) on 0.6.0 and [all three P6 inspections](m3-eval/3.6A.md#preliminary-ai-inspection--2026-12-25) still fail the layout cue screen. The owner [approved C1 fairness and the prospective brief](m3-eval/decisions.md#wave-39).

- [P1 failed the pilot gate](m3-eval/3.2A.md). No author-requested checks, eligible number-lint observations or comparable maps. Thirteen interrupted replies lack usage. Keep P1 separate from later cohorts.

- The [frozen 0.6.0 validator](m3-eval/2.1C.md) returned three malformed shared-scale diagnostics. The [isolated 0.6.1 consumer](m3-eval/3.9A.md#strict-validator) returned none. The [120 Hz Intel Arc repeat](m3-eval/decisions.md#local-timing) passed locally. The 144 Hz RTX 4070 check remains outstanding.

- [M3 on Intel Arc at 60 Hz](m3-eval/1.4A.md#hardware-timing) measured a 16.9 ms blank p99 and 16.9–17.1 ms full scroll. Verify the 0.6.2 candidate on the 144 Hz RTX 4070 before release or timing claims. The [agent review](m2-scoring.md#m3-review--wave-14) also identifies two minor callout limitations.

- [Wave 4.4 timing](m2-v4/4.4A.md#hardware-timing) passed at 144 Hz on an RTX 4070.
  Interaction p99 was 7.1 ms and full scroll p99 was 7.1–13.8 ms. A few
  intervals exceeded 50 ms. The [60 Hz laptop](m2-v4/4.2A.md#frame-timing)
  still missed 16.7 ms even on the blank control.

- Both V4 Potomac examples report `TEXT_OVERFLOW_LIKELY` for the comparison.
  All six readings fit at 390 × 844. Scroll the card for the source notes.

- [Live terrain](m2-v4/wave-3.3.md#live-terrain-checks) was intermittent. Both Stage 2 and
  Stage 3 had requests pending after 15 s. The final Chrome sweeps passed
  with maximum waits of 13.9 s for Atlas and 11.8 s for Night.

- The V3 GLB reader validates metadata and byte ranges. The browser checks
  actual decoding. Both 4,100-point stub terrain runs settled within
  the 10 s deadline, but individual SwiftShader callbacks reached 24.1 ms.
  The [Stage 3 hardware check](m2-v3/stage-3.md#hardware-timings) measured
  16.9 ms p99 on both workloads and the blank page at 60 Hz. The limit
  remains 16.7 ms for new measurements. The owner accepted this
  specific baseline result on 2026-12-19. At 120 Hz the stories and both
  synthetic workloads measured 8.5 ms p99. The three live terrain
  checks passed after retrying a timeout and an interrupted run.
  On Ubuntu the stubbed Potomac scroll test intermittently exceeded
  its 15 s deadline during [CI](m2-v3/stage-4.md#remote-ci). It passed
  on rerun without a timeout change. Physical phone performance remains
  unverified.

- Visual quality was below the bar (<60/100) before M2. The defects are listed in
  [visual-engine.md](visual-engine.md#why-the-current-output) (M2). Fixed
  in Wave 1: raw legend IDs, caret units, and the encoding that hid the 2025
  drop. Fixed in Wave 2: all 6 layout findings; Potomac's QA report is clean
  at desktop and phone sizes (stub-online and offline). Fixed in Wave 3:
  annotation buttons over small symbols, and gauges merging into one blob in
  the phone overview; QA is clean at p = 0, 0.5 and 1. Fixed in Wave 4 (K):
  symbol size (`maxRadius`), context colours from the theme, the double
  OpenFreeMap credit, flight callout collisions and long phone narration.
  The owner scored both variants 77/100 on 2026-10-23 (target ≥ 75); the
  weakest areas are motion and camera (9/15) and attention and annotation
  (10/15). V2 review on 2026-11-09 scores both variants 86/100 (target ≥ 80),
  with no additional owner-named defects. V3 passed at 88/100 each on
  2026-12-21 with a target of 83 and no owner-named defects.
- Motion limits: `stagger` cannot apply to
  `line-reveal` or to scrub and step tracks (diagnostics say so). Frame
  timing includes rendering and scheduling. Earlier headless runs used
  software WebGL and do not establish hardware performance. With 5,000 extra points in one scene,
  callout placement still costs about 42 ms per frame at p95 on a phone-sized
  map (desktop 16.7 ms); 1,000 points stay within 16.7 ms on both.
- V2 review fixes: foreground-colour ghosts at 45% opacity, a shared
  60 km maximum display height (same quantities and zero baseline), 2.6 km
  footprints and a closer comparison view improve phone readability. The
  river flight is wider and its return and final pull-back keep gauges
  clear of panels. Both variants pass final Linux offline and unavailable
  sweeps with zero findings (24 captures and 134 flight samples each).
  All 90 affected goldens match exactly, with five-run noise 0 and the
  unchanged 0.0005 tolerance. The 2026-11-09 idle investigation found a
  loaded terrain map with no scheduled frame and no idle event. Pending
  readiness waits now request a repaint when loaded and stationary, while
  still requiring a real idle event and each tier's first draw. Both final
  live sweeps pass with zero findings (24 captures and 134 flight samples
  each), at the original 15 s limit. An intermediate night run had one
  genuine tile-request timeout; its fresh canonical CLI run passed. Network
  availability remains external; the captured timeout is preserved in the
  execution plan instead of being reclassified as success.
- Performance target verified on the reference laptop: installed Chrome
  156.0.8078.80 selects Intel Arc 140V/Direct3D11; bundled Chromium's
  default path still selects SwiftShader. Offline frame p99, desktop /
  phone viewport: atlas 8.5 / 8.6 ms, night 16.7 / 16.6 ms; the synthetic
  1,000-column morph 8.5 / 8.5 ms, update cost p95 0.5 / 0.5 ms.
  All meet ≤ 16.7 ms. Reports now identify the browser and actual renderer.
  The prior SwiftShader numbers remain valid software measurements;
  physical-phone performance remains unverified. See the reproduction
  commands in [m2-scoring.md](m2-scoring.md#hardware-performance-follow-up-2026-11-09).
- [Nine Potomac phone captures](m2-v4/4.2A.md#linux-references) in the
  Playwright Noble image differ from the retained Ubuntu references in
  the V3 particle legend. All 76 new V4 references matched locally.
  [Ubuntu passed all 244 comparisons](m2-v4/4.4A.md#final-ci) on `e4e4c0f`.
  Windows text differences remain non-gating. The stubbed Potomac scroll
  intermittently times out. macOS and Windows hit the
  three.js terrain refinement deadline on `36291c3`. The cause remains open.
- The legacy Potomac fixture still uses format 0.1. CSV can be added and
  inspected, but the current compiler cannot yet render CSV layers.
- The routine headless browser smoke test still stubs the online style so it
  remains network independent. Both separate final live sweeps passed on 2026-11-09.
- The 0.1.0 npm release did not include provenance. Releases use the GitHub
  `npm` environment secret; this machine has no npm login (`ENEEDAUTH`).
- The fresh Claude Code agent trial could not start because its API connection
  was refused before any tokens or tool calls. The owner deferred that trial
  beyond M1 on 2026-10-21. The direct CLI trial passed.

## Log

- 2026-12-30 Completed the [31-task synthetic R rehearsal](m3-eval/3.11C-analysis.md#31-task-rehearsal) offline. Verified all 17 Holm adjustments, 544 contrasts, 50/50 EOR resamples and Figures 3–8. Seven of 92 fits withheld inference. Next, verify M8 cache pricing and qualify the ten model slots before requesting P8.

- 2026-12-29 Completed the benchmark expansion from `out/m3/expansion/`, adding 18 unseen tasks (`T14`–`T31`: 5 independent non-WDI sources + 13 non-overlapping WDI indicators with 12 country-polygon tasks and 2 $N \ge 8$ trend tasks) to reach 24 unseen clusters (87.5% paired-normal planning sensitivity at 0.8 SD, $\alpha = 0.05/4$; 31 total tasks, 379 manifested files, 341 claims) and scaled audit, harness, outcome scorer, scorecards, blind pack, and R scripts to 3,906 runs / 1,302 revisions / 1,240 expert specimens. Passed `eval/audit.py --changes`, 6/6 `eval/audit_test.py`, 33/33 `eval/benchmarks.test.mjs`, 119/119 Node eval/reader tests, and ESLint; offline R container rehearsal awaits Docker Desktop startup. Next, re-run the 31-task R synthetic rehearsal in `mapbard-stats:w31`, verify M8 cache pricing, and qualify the ten slots before requesting P8.

- 2026-12-29 Rehearsed the ten-model design, aligned median specimen selection, diagnosed EOR and tightened transport and pricing checks. Passed 119 Node evaluation tests on the host, 15 benchmark tests, five offline Docker arms, synthetic R including 50 EOR resamples and the task sensitivity check. Next, review task count, verify M8 pricing and qualify the ten slots before requesting P8.

- 2026-12-29 Replaced the confirmatory model slots with a 5-series × 2-tier (10-slot `M1`–`M10`) cloud API matrix (Gemini 4 Carbon/Hydrogen, OpenAI GPT-6.3 Astra/GPT-6.1 Terra, Z.ai GLM-5.4/5.3-Flash, Alibaba Qwen4-Max/3.8-Flash, DeepSeek-V4-Pro/Flash; no Claude or local serving) and scaled matrix, scorecards, blinding, and R scripts to 1,638 runs / 546 revisions / 520 expert specimens. 113/114 eval tests (the offline reader-scene npm install test hit Windows sandbox EPERM), preflight dry-run, matrix plan, ESLint, and Prettier passed; R synthetic container check and live 10-slot preflight remain to run. Next, configure provider keys, run live preflight and smoke gates, and re-run R synthetic checks.

- 2026-12-27 Integrated the local [Wave 3.11 checkpoint](m3-eval/wave-3.11.md). Build, package freeze, lint, 672 Vitest cases, 113 evaluation tests, four probes, eight Chromium tests, four evidence themes, strict validator, benchmark audit, offline Docker rehearsal and synthetic R checks passed. Next, review the inconclusive EOR fit and resolve blocked model access before P8. The owner deferred 144 Hz closure.

- 2026-12-27 Completed full product, scientific, statistical, and harness review; hardened evidence core/linter, renderer/popover/three.js terrain/callouts, CLI, eval harness/scoring, reader-study 18-sequence 3-way balance, blind-pack autosave, and R GLMM/$R^2$ scripts; planned [Wave 3.11](m3-eval/wave-3.11.md) and refined [ROADMAP.md](ROADMAP.md) & [experiment-readiness.md](experiment-readiness.md). Five-package build, ESLint, 665 sandbox Vitest cases (excluding 2 Windows-junction symlink tests), 84 eval/probe tests, 8 browser smoke tests (0 pixel drift), and 4 evidence themes passed; R synthetic container and 144 Hz RTX 4070 timing remain to run. Next, execute [Wave 3.11](m3-eval/wave-3.11.md) (`0.6.2` freeze/release and pre-`P8` protocol v2).

- 2026-12-26 [Wave 3.10](m3-eval/3.10A.md) held Stage 3 after five P7 worker faults. Sealed 196 files, integrated three audits and fixed cancellation cleanup and replay. Build, lint, workspace, benchmark, evaluation and archive checks passed. Next, resolve transport latency before a separately qualified cohort.

- 2026-12-26 Integrated [Wave 3.9](m3-eval/3.9A.md) locally. Froze 0.6.1, wired P7 and added model preflight. Build, lint, package smoke, workspace and evaluation tests, P6 replay, strict validation (120/120) and the solo Docker retry passed. Next, check runtime and quota before [Wave 3.10](m3-eval/wave-3.10.md) qualification.

- 2026-12-26 Moved the [community plan](community-hub.md) to the independent `mapbard-hub` repository at `a4633dd`. Verified transfer hashes, links, formatting and diffs. Next, continue Hub planning there and keep package releases independent.

- 2026-12-26 Planned [Wave 3.9](m3-eval/wave-3.9.md) (`0.6.1` runtime freeze, `P7` cohort wiring and `M1`–`M6` preflight prep) and [Wave 3.10](m3-eval/wave-3.10.md) (prospective `P7` pilot, parallel audits, human blinding and `eval-protocol-v1` freeze). Docs formatted with Prettier and `git diff --check` passed; no code or tests changed. Next, commit Wave 3.8 closeout docs, record owner sign-off and launch `3.9A`–`3.9C`.

- 2026-12-26 Separated the [hub plan](community-hub.md) from the package roadmap and replaced both homepage studies with a 3D design brief. Checked portable links, formatting, diffs and the cutaway concept in Chromium at six widths and without WebGL. Next, hand off to a separate hub repository.

- 2026-12-26 Planned the [community hub](community-hub.md) from animated discovery through permission to distribute. All 11 atlas tests, four Playwright gallery sizes, concept checks, Markdown links, formatting and diff checks passed. Next, run Wave 1.2 against the live stories and a guest project.

- 2026-12-25 Added the [World atlas](../examples/atlas/README.md) and source recipes. Build, lint and workspace tests passed on rerun. Playwright checked four gallery sizes, 328 desktop and phone captures and 576 camera samples with no findings or remote requests. Next, collect owner scores against the visual rubric.

- 2026-12-25 Closed [Waves 3.7 and 3.8](m3-eval/3.8A.md#canonical-ubuntu-refresh) with two Ubuntu count panel captures. [All ten visual jobs](https://github.com/GeoScenarioScripter/map-bard/actions/runs/51879856797) passed 260/260. Next, review human blinding, C1 fairness and sampling before another runtime freeze.

- 2026-12-25 Integrated [Wave 3.8](m3-eval/3.8A.md) and refreshed 108 phone captures. Build, lint, workspace tests, 11 benchmark checks, 80 evaluation tests, 48 visits and three blind inspections passed. Next, resolve the two inherited mismatches in 260 Linux comparisons.

- 2026-12-25 Planned [Wave 3.8](m3-eval/wave-3.8.md) (docked phone sheet for `sidecar`/`split`/`chapter`, distance-scale parity and `chrome` cue granularity, scoped Linux phone golden refresh and fresh `T1`–`T3` blind AI re-inspection). Docs formatted with Prettier and `git diff --check` passed; no code or tests changed. Next, launch `3.8A`–`3.8C`.

- 2026-12-25 Integrated [Wave 3.7](m3-eval/3.7A.md). Build, lint, workspace tests, 11 benchmark checks, 77 evaluation tests and 48 offline visits passed. Blind review blocked scoring on phone layouts. Next, rehearse a docked phone sheet and review scale controls.

- 2026-12-25 Planned [Wave 3.7](m3-eval/wave-3.7.md) (cue-screen rubric/diagnostics, versioned shared layout brief and zero-quota `T1`–`T3` development rehearsal with blind AI re-inspection). Docs formatted with Prettier and `git diff --check` passed; no code or tests changed. Next, confirm Wave 3.7 scope and launch `3.7A`–`3.7C`.

- 2026-12-25 [Three AI reviewers](m3-eval/3.6A.md#preliminary-ai-inspection--2026-12-25) inspected 100 frames each. Verified image hashes and checked each response set against the private key. All three failed the cue screen. Next, rehearse shared layout options on development examples before another pilot.

- 2026-12-25 Prepared the [P6 cue inspection](m3-eval/3.6A.md#visual-cues) outside Git. Verified the archive and ZIP, loaded all 100 frames offline in Playwright and confirmed a simulated cue blocked scoring. Next, collect an independent inspection and check it against the same private key.

- 2026-12-24 [Wave 3.6](m3-eval/3.6A.md) fixed metadata checks and count traces and added a visual cue screen. Workspace tests, 65 evaluation tests, lint, strict validator, P6 replay and desktop/phone Playwright passed. Next, independently inspect the new sample and agree on framing before a new pilot.

- 2026-12-24 [Wave 3.5](m3-eval/3.5A.md) completed the T4-first P6 pilot. Full tests, 57 evaluation tests, 25 offline checks, corpus audit and gallery checks passed. Next, address metadata false positives and review condition cues before another freeze decision.

- 2026-12-24 [Scenario review](m3-eval/scenario-selection.md) recommends T4 first and T4, T6 and T9 for paper figures. Checked three design studies in Chromium, the 125-file audit and four audit tests. Next, review the capture plan before a new pilot. Stage 3 remains open.
- 2026-12-24 [Waves 3.3–3.4](m3-eval/3.4A.md) qualified P5, audited 25 cells and measured one separate Codex trial. Build, lint, full tests, 51 evaluation tests, corpus audit and Docker Playwright passed. Next, review the revised protocol and confirm access and budget before a new pilot.

- 2026-12-24 [Wave 3.2](m3-eval/3.2A.md) recorded 25 P1 runs, 0 usable builds and 13 incomplete usage records. Regression, metadata audit and 120 Hz repeat passed. Hold freeze and Stage 4. Next, qualify a separate pilot model.

- 2026-12-23 Integrated [Wave 3.1](m3-eval/decisions.md#wave-31) through `4848437`. Build, lint, 651 Vitest cases, browser checks, 25 evaluation tests, offline Docker and synthetic R rehearsals and 120 Hz probes passed. Next, local P1 preflight and the 25-cell pilot.

- 2026-12-23 Integrated [Wave 2.2](m3-eval/2.2A.md) from `6a68afb`. Independent agent reviews, 125 manifest entries, 177 claims, nine revisions, four negative tests, 651 Vitest cases, browser checks, lint and strict source validation passed. Next, Wave 3.1 with the frozen archives.

- 2026-12-23 Integrated [Wave 2.1](m3-eval/decisions.md#wave-21) through `edcea36`. Build, lint, 650 Vitest cases, browser and probe checks, frozen replay, strict source rerun and local 120 Hz timing passed. Next, Wave 2.2 corpus audit.

Add one line per working session: date, what changed, the checks run, and the
next step. Details belong in commit messages.

- 2026-12-23 Integrated [Wave 1.4](m3-eval/1.4A.md). Build, lint, 640 Vitest cases, probe tests, browser checks, 200 Linux captures, installed 0.6.0 tarballs and [all 13 CI jobs on `133eb11`](https://github.com/GeoScenarioScripter/map-bard/actions/runs/51485430930) passed. Agent scores were 89 and 90 for both editions. Next, Stage 2 Wave 2.1 with [144 Hz timing carried forward](m3-eval/decisions.md#wave-14).
- 2026-12-23 Integrated [Wave 1.3](m3-eval/1.3A.md) through `f426675`. Build, lint, 640 Vitest cases, four probes, seven browser tests, four reader themes and 200 Linux captures passed. Next, Wave 1.4 acceptance.
- 2026-12-23 Integrated [Wave 1.2](m3-eval/decisions.md#wave-12). Build, lint, package and integration tests, browser reruns and 244 Ubuntu references passed. Windows CI needs a fresh run. Next, Wave 1.3 from `bfaf65f`.
- 2026-12-23 Integrated [Wave 1.1](m3-eval/1.1A.md). Build, lint, nine legacy compiles and 588 tests passed including a targeted browser rerun after isolating generated output. Next, Wave 1.2 from `b8ca64c`.

- 2026-12-23: Updated [experiment-readiness.md](experiment-readiness.md) for the closed M2 `0.5.0` baseline (`c808c07`, compiled `0.6.0`, 9 CI visual projects / 244 Linux goldens) and the [M3 handoff](m2-v4/4.4A.md#m3-handoff), unifying M3 product delivery (`COMPILED_VERSION` `0.7.0`, shared `views.ts`/`change.ts` `pairObservations`, bindings across prose/annotations/legends, optional `vendor/tier-evidence.js` offline popovers keeping core JS at `~421.1 KiB ≤ 450 KiB`, V3/V4-aware 6E critic rules) with the SCI Q1 paper blueprint (Figures 1–8 & Tables 1–4, honest `3` Dev [`T1`–`T3`] + `6` Held-Out [`T4`–`T9`] benchmark split, 100-mutant `validator-bench`, 702-run 5-arm ablation, longitudinal data-drift test, and blind expert + reader calibration studies) and updated [ROADMAP.md](ROADMAP.md). Formatted changed docs with Prettier and ran `git diff --check`; no code or tests changed. Next, start Stage 1 Wave 1.1 (`1.1A` M3 & audit contracts).

- 2026-12-23: Fast-forwarded local main to `c808c07` and carried forward local research notes. Verified that main matches origin/main, the five package manifests read 0.5.0, and the documentation diff passes Git whitespace checks. Next, review the [M3 handoff](m2-v4/4.4A.md#m3-handoff).

- 2026-12-23 Pushed `e4e4c0f` and closed [M2](m2-v4/4.4A.md#final-ci) after all 12 CI jobs passed. Applied the [0.5.0 release](m2-v4/4.4A.md#npm-release) across all five packages. Local build and installed tarball checks passed. Next, plan M3.
- 2026-12-23 [V4 Wave 4.4](m2-v4/4.4A.md) passed build, lint, 583 tests, package smoke, first-slice, 496 captures and 144 Hz probes. CI passed all 12 jobs on `5eeab4a` after a Windows retry. Added synchronized resize coverage and audited M2 for M3. Next, verify the final revision in CI after an authorized push.
- 2026-12-23 Fast-forwarded the V4 mainline from `037cd1e` through `9b44962` for the [Wave 4.4 handoff](m2-v4/wave-4.3.md#handoff). Ancestry and diff checks passed. Next, review CI and run the hardware probes on the 120 Hz machine.
- 2026-12-23 Integrated [V4 Wave 4.3](m2-v4/wave-4.3.md) locally at `3305e72`. Build, lint, 583 tests, first-slice, package smoke and a disposable 0.5.0 rehearsal passed. All 140 publication files matched. Next, run the Wave 4.4 audit, repeat at 120 Hz and verify Ubuntu references after an authorized push.
- 2026-12-22 Reviewed [V4 Wave 4.2](m2-v4/4.2A.md) locally through `00c8780`. Owner confirmed both fixes and 88/100 each. Build, lint, 583 tests, pack, first-slice and four network modes passed. Next, repeat at 120 Hz and check Ubuntu references after an authorized push.
- 2026-12-22 Integrated [V4 Wave 4.1](m2-v4/wave-4.1.md) locally through `32fc6bd`. Both Potomac stories now have linked gauge comparisons. Build, lint, 583 tests, package smoke, first-slice, 216 captures and four live midpoint checks passed. Next, repeat the 120 Hz probes and prepare Wave 4.2 visual review.
- 2026-12-22 Integrated V4 through `7503dee` on `main`. Verified fast-forward ancestry, a clean diff check and the frozen build. The display still runs at 60 Hz. Next, check CI and repeat the [hardware probes](m2-v4/3.3C.md#timing-protocol) at 120 Hz before Wave 4.1.
- 2026-12-22 Integrated [V4 Wave 3.3](m2-v4/wave-3.3.md) through `51dbd1e`. Build, lint, 580 tests, pack, first-slice and 208 gallery captures passed. Rechecked the grip fix in Playwright. Both live themes passed on retry. Next, rerun the timing probes at 120 Hz.
- 2026-12-22 Enabled public V4 playback in [Wave 3.2](m2-v4/3.2A.md) at `eba4154`. Build, lint, tests, pack, first-slice and all 12 compatibility screenshots passed. Next, run the parallel 3.3 proof sessions.
- 2026-12-22 Merged [V4 Wave 3.1](m2-v4.md#wave-31--three-parallel-implementations) at `70b2410`. Build, lint, 556 Vitest, three probe and four browser tests, pack and first-slice passed. All 12 Playwright screenshots matched 2.3. Next, connect public playback in 3.2.
- 2026-12-22 Completed [V4 Wave 2.3](m2-v4/2.3A.md) at `06ea591`. Build, lint, tests and package smoke passed. All 11 compiled payloads and 12 Playwright screenshots matched Wave 2.2. Next, implement comparison, charts and layouts in 3.1.
- 2026-12-22 Integrated [V4 Wave 2.2](m2-v4/wave-2.2.md) at `5d6ea30`. Build, lint, tests and package smoke passed locally. All 11 compiled payloads and 12 Playwright screenshots matched Wave 2.1. Next, integrate the foundation fixtures in 2.3A.
- 2026-12-21: Integrated [V4 Wave 2.1](m2-v4/2.1A.md) at `113fc64` with compiled 0.6.0 and guarded comparison, chart and layout contracts. Build, lint, tests, pack, four Potomac payload comparisons and desktop/phone Playwright checks passed locally. Next, branch 2.2A/B/C from the handoff.
- 2026-12-21: Recorded owner approval of [V4 Wave 1.3](m2-v4/1.3A.md). Reviewed all three spikes, checked 202 pinned states in Chrome, reproduced the divider intercepting a tap and verified docs and source data. Next, freeze contracts in 2.1A.
- 2026-12-21: Reproduced the three parallel [V4 Wave 1.2 spikes](m2-v4/wave-1.2.md). Build, lint, 490 tests, package smoke, eight Potomac sweeps and serial Chrome probes passed locally after timeout retries. Next, review Wave 1.3 recommendations with the owner.
- 2026-12-21: Planned [V4](m2-v4.md) with both layouts and a dedicated Potomac comparison scene. Checked the plan structure, links, formatting and six readings against the source files and oracle. Docs only. Next, run Wave 1.2 prototypes from the verified V3 base.

- 2026-12-21: Pushed V3 through `9d589da`. Fixed two path-sensitive tests and refreshed 15 phone screenshots from the Linux runner. All ten [CI jobs](https://github.com/GeoScenarioScripter/map-bard/actions/runs/50767951810) passed after one Ubuntu rerun, including all 168 visual comparisons. V3 is complete. Next, plan V4 comparison and charts. Releases await an owner request.

- 2026-12-21: Owner accepted both Potomac variants at 88/100. Integrated [Wave 4.3](m2-v3/stage-4.md#wave-43-integration) at `72f7f6c` with the 0.4.0 authoring pack, READMEs, staged Changeset and tarball checks. Build, lint, 490 tests, installed packages and an isolated 0.3.0 → 0.4.0 rehearsal passed. Next, remote CI after a requested push. Package versions remain unapplied.

- 2026-12-21: Reviewed and hardened [experiment-readiness.md](experiment-readiness.md) for SCI Q1+ rigor and full-speed product alignment (complete $\mathcal{G}_{\text{6E}} \times \mathcal{D} \times \mathcal{E}$ invariant matrix, conflict-free V3/M3 `0.3.0` contract ownership and pre-critic binding resolution, zero-false-positive rules on existing examples, 12 diagnostics + 80-specimen `validator-bench`, 8-task Dev/Held-Out corpus `T1`–`T8`, deconfounded `C1`–`C4` + `C2.5` hermetic harness, balanced $3 \times 2$ family-paired model matrix, Stage 3 offline reader popovers, Stage 4 $R \ge 3$ blind audit + $N \ge 60$ reader calibration study, and Binomial/NegBin GLMM statistical plan) and reconciled [ROADMAP.md](ROADMAP.md). Docs formatted with Prettier; no package code or V3 worktree edits touched. Next, confirm whether to commit these planning docs and sequence V3 `2.1A` vs. Eval `1.1A`.

- 2026-12-21: Planned [experiment-readiness.md](experiment-readiness.md) (stages → waves → sessions: Stage 1 contracts/critic/benchmarks/M3 evidence core, Stage 2 CLI audit/6-model C1–C4 harness/pilot) and linked it from [ROADMAP.md](ROADMAP.md), preserving full-speed product development and uncommitted V3 work. Docs formatting checked with Prettier; no code or tests changed. Next, confirm whether to commit these docs and/or kick off Stage 1 Wave 1.1 (`1.1A`) alongside V3.

- 2026-12-20: V3 Wave 4.2 local checks on `codex/v3-acceptance`. Added the wind story and three gallery to the CI matrix, refreshed Linux goldens and prepared scoring sheets. All 90 Linux comparisons passed, final live checks found zero issues across 72 captures and 268 flight samples, and story and synthetic p99 was 8.5 ms at 120 Hz. Next, owner scoring and any named fixes. Remote CI awaits a requested push.

- 2026-12-19: The owner accepted the 60 Hz baseline result and credited USWTDB subset. Integrated Wave 4.1 at `2752fe5` on `codex/v3-acceptance` with two Potomac themes, three turbines, phone layout and terrain readiness fixes. Build, 490 tests, lint, package smoke, both build modes and static checks passed. Next, Wave 4.2 visual acceptance, timings and scoring.

- 2026-12-17: V3 Wave 3.2 integrated at `cb62171` on `codex/v3-techniques`. Added projected model QA, the synthetic gallery and hardware probes. Build, 486 tests, lint, tarball smoke, Potomac comparisons, 54 Linux captures and 18 exact goldens passed. Both workloads and the blank page measured 16.9 ms p99 at 60 Hz. Next, repeat the 16.7 ms gate on a higher-refresh display.

- 2026-12-17: V3 Wave 3.1 integrated at `ac4ce6c` on `codex/v3-techniques`. Three parallel sessions delivered flow particles, models with lighting and a reproducible CC0 turbine. Frozen install, build, all 478 tests including a corrected Playwright rerun, lint, tarball smoke, four Potomac comparisons and 252 Linux captures passed with 126 exact golden matches. Next, Wave 3.2 gallery, model QA and frame probes.

- 2026-12-17: V3 Wave 2.2 integrated at `d5a63eb` on `codex/v3-foundation`. Added local model registration and locking, guarded publication and the optional three.js runtime. Frozen install, build, 454 tests including Playwright, lint, package smoke, F1–F9, four compiler comparisons and 252 Linux captures (126 exact offline matches) passed. Next, Stage 3.1 techniques and example assets.

- 2026-12-17: V3 Wave 2.1 merged at `d8c0a53` on `codex/v3-foundation`. Compiled 0.5.0, model and particle contracts, phase tracks and synthetic fixtures. Frozen install, build, 394 tests, lint, package smoke, four compiler comparisons and 96 Linux captures passed (48 exact offline matches). Next, run 2.2A and 2.2B in parallel.

- 2026-12-17: Detailed [Stage 2](m2-v3/stage-2.md) in three session briefs and a lead plan covering fixtures, failure recovery and nine acceptance cases. Checked source references, links, examples and formatting. Planning only. Next, record owner decisions and capture the pre-2.1 baseline.

- 2026-12-17: Refined the V3 owner decisions, 2.1 contracts, 2.2 file ownership and browser acceptance matrix. Checked against schema, compiler, renderer, CLI and spike sources. Documentation checks only. Next, confirm the recommendations and technical table before 2.1A.

- 2026-12-17: Fetched origin and checked that main already contains origin/main at `01a6345`. Reviewed the V3 plan and current schema (compiled 0.4.0). No build or tests for this status update. Next, confirm the Stage 1 decisions and table, then start Wave 2.1's compiled 0.5.0 contract.

- 2026-11-09: V3 Stage 1. Wrote [m2-v3.md](m2-v3.md) (stages → waves → sessions) and ran Wave 1.2 as three parallel subagent spikes on throwaway branches: A three.js adapter (resetState before draw required, per-scene origin < 0.04 px, tier 161.6 KB gzip, 0 offline requests, 0 SwiftShader noise, idle still fires while looping), B flow particles (GPU path lookup, exact per-reach density and morph, terrain needs a 50 m elevation profile and depth bias), C glTF assets (embedded GLB and inline meshopt work offline, true scale within 0.32 px, theme lighting needs colour management off; Quaternius no longer CC0; turbine database usable, terms to confirm). Lead reran all frame timings alone (hw p99 ≤ 11.1 ms except CPU-spun rotors 15.3 ms) and inspected key captures; results and decision table recorded. No package code changed, so no build, tests or lint; nothing on a physical phone. Next: owner confirms the (owner) decisions and the decision table, then Stage 2.

- 2026-11-09: Pushed the four prepared commits through 898aaf3 at the owner's request. CI run 42571212244 passed all eight jobs: three-OS build/test/lint/package checks and all five visual projects, with 126/126 committed Linux goldens matching exactly. Marked V2 complete and recorded the handoff. Next: V3 execution plan and three.js integration spike; 0.3.0 version application/publication still awaits a release request.

- 2026-11-09: Closed the three V2 review gaps locally: recovered loaded-map idle stalls without weakening the 15 s check, recorded actual WebGL renderer/browser metadata and passing Intel Arc frame probes, and recorded the owner's 86/100 for both themes. Build, all 380 tests (serial Windows workers), lint and installed-tarball smoke pass. Both final live sweeps, atlas offline, night unavailable and deck-gallery stub have zero findings; screenshots inspected. An intermediate night tile-host timeout is preserved in the plan. Next: owner-requested push for fresh CI, then release when requested; versions unapplied, no push or publish.

- 2026-11-09: Fixed V2 ghost contrast, phone columns and flight framing; added invisible-callout and altitude-projection regressions plus a synthetic 1,000-feature morph probe. Started 5.5: skill 0.3.0, backend capabilities, READMEs, all-five-package 0.3.0 Changeset and expanded tarball smoke. Build, lint, package smoke and all 377 tests pass across final Linux/Windows runs after documented timeout reruns; 90 Linux goldens match exactly and both Potomac offline/fallback sweeps have zero findings. Final live: night clean, atlas one phone idle timeout, neither has overlaps. Desktop performance and owner scoring also remain open. Next: resolve the remaining release review gaps; no push or publish.

- 2026-11-08: Generated all five Linux golden sets through CI run
  42554670343 (all eight jobs passed), inspected all five contact sheets,
  and independently compared fresh captures in the Playwright Linux
  container: 126/126 exact matches, five-run noise 0. Offline and
  unavailable: 0 errors; each Potomac variant retains 11 flight warnings,
  others 0. Three-OS build/test/lint/package checks passed in CI. No
  runtime or tolerance changes. Next: owner V2 scores (target ≥ 80), named
  fixes, then 5.5; live idle timeouts and performance gaps remain open.

- 2026-11-08: Started 5.4: expanded visual CI to five explicit project
  paths and prepared V2 owner scoring sheets; corrected the stale plan
  introduction. Windows/Linux builds and lint pass. Windows tests failed
  14 core tests on timeouts (plus cleanup errors); Linux core passed
  127/128 with one timeout under capture load; a final Windows rerun with
  captures stopped passed all 375 tests including browser smoke.
  `actionlint` unavailable. Atlas live: two idle
  timeouts, 12 warnings; night live: one timeout, 12 warnings. Both contact
  sheets and atlas full-size terrain captures inspected.
  Linux golden update failed at contact-sheet generation (30 s timeout);
  stopped the batch and preserved committed goldens. Next: regenerate
  Linux goldens without concurrent captures, finish live review,
  then owner scoring and CI after an explicitly requested push.

- 2026-11-05: Step 5.3 merged: O (Potomac V2 columns and change symbols,
  both variants; phone rail CSS fix beside a basemap notice) fast-forwarded,
  then P (`examples/projects/migration-flows`; arc legend key deduped per
  source and colours) merged; built in parallel worktrees, see each "as
  built" note in m2-visual.md. Old 5.2 worktrees removed. Checks on the
  merge: build, 374 tests and lint pass; `check --visual` 0 errors on both
  Potomac variants (offline 13 warnings: 11 in flight, the offline notice,
  the Windows golden mismatch; unavailable 11), migration-flows (offline
  only the offline notice; unavailable 0) and both galleries offline (only
  the offline notice); Potomac and migration-flows contact sheets
  inspected. From the agents only: stub runs, live runs (Potomac 1–3
  idle-timeout errors per variant, as V1 from main that day),
  frame probe (offline desktop p99 50 ms, phone 16.8 ms, V1 the same).
  Not met: Potomac live 0 errors, desktop p99 ≤ 16.7 ms. Not run: the
  1,000-feature morph probe, CI (no push; the `visual` job will fail on the
  stale Potomac goldens until 5.4). Next: step 5.4.
- 2026-10-28: Step 5.2 merged (`5c6a8fe`): M (columns, extrusions,
  change symbols, morph, hexbins, `DEPTH_UNSEEN`,
  `ENCODING_AREA_DISTORTED`, gallery-maplibre) and N (deck.gl 9.4 tier,
  arcs, trips, flow legends, per-tier budget, gallery-deck), built in
  parallel worktrees; see each "as built" note in m2-visual.md. Checks on
  the merge: build, 368 tests and lint pass; `check --visual` 0 errors on
  both galleries (offline and stub, 0 warnings beyond the offline-basemap
  notice) and both Potomac variants (offline 6 and stub 8 in-flight
  warnings, as before); both gallery contact sheets inspected. Not run:
  live and unavailable runs on the merge (N saw live idle timeouts, also
  on Potomac), frame budgets (gallery-deck desktop p99 50 ms under
  SwiftShader), Linux goldens (5.4), CI (no push). Next: step 5.3, O ‖ P.
- 2026-10-23: Owner confirmed the V2 backend table. Step 5.1 (`cd39f47`):
  compiled 0.4.0 (layer backends, derived sources, height and width
  scales, `grow`/`morph`/`trail` tracks, generated callouts, theme
  `light`), V2 schema fields, stub technique modules answering
  `CAPABILITY_UNSUPPORTED`, tier loading with a stub deck tier, and
  `projectAltitude`. Checks: build, 308 tests, lint and browser smoke
  pass; a stub-deck story ran from `file://` in headless Chrome (ready,
  layer bound to the tier, 0 requests, no console errors) and the size
  report counts the tier; Potomac's compiled spec differs from 0.2.0's
  only by version, `theme.light`, backends and an empty `derived`; in the
  Linux Docker image both Potomac variants matched their goldens (24/24
  each, worst difference 0, 0 errors, 6 offline in-flight warnings as
  before). Not run: `actionlint` (no workflow change), live runs, CI (no
  push). Next: step 5.2, M ‖ N in parallel worktrees.

- 2026-10-23: Owner settled the V2 decisions (MapLibre for columns,
  extrusions, change and hexbins; compile-time change values; ACS
  state-to-state migration flows; score target ≥ 80). Ran step 5.0 on the
  throwaway branch `spike/v2-5.0` (`spike/`): MapLibre extrusions sit on
  live terrain; deck.gl columns are buried by the terrain height (40–50%
  short on ridges); morphs redraw every frame only with feature state
  (paint and `global-state` re-layout: 37–40% of frames at 5,000);
  tier 231.5 KB gzip with arcs, 243.2 KB with trips; SwiftShader noise 0;
  `file://` offline 0 requests; deck.gl arcs fail on the globe; altitude
  projection ≤ 0.1 px. Live captures inspected. No package code changed,
  so no build, tests or lint run; measurements in headless Chrome only,
  not on phone hardware. Next: owner confirms the backend table, then
  step 5.1.
- 2026-10-23: Released 0.2.1 at the owner's request (`mapbard` and
  `@mapbard/renderer`; schema, core and knowledge stay 0.2.0). Applied
  the changeset, then build, all tests (browser smoke included), lint and
  `test:pack` passed locally. Pushed `8e65224`; release run 39923995931
  passed `verify` on three OSes and published both with `latest` (a first
  dispatch with a mistyped ref, 39923939583, was cancelled). The registry
  served the renderer tarball about 6 minutes after publish; a clean
  `npm install mapbard@0.2.1` reported 0.2.1 and carries the Blob worker.
  Next: owner decisions on V2, then step 5.0.
- 2026-10-23: `file://` fix. In a reader's Chrome, stories opened from
  `file://` drew no basemap or layers: Chrome blocks `new Worker` on a
  `file://` script, and MapLibre 6 starts a module worker for a cross-origin
  Blob, which Chrome also blocks there. The page now loads the worker source
  as a string (`vendor/maplibre-gl-worker.js`) and passes MapLibre a Blob URL
  ending `#.cjs` (MapLibre's switch to a classic worker; recheck it on a
  MapLibre upgrade). Every browser launch drops
  `--allow-file-access-from-files`, which had hidden the failure, and the
  smoke test now waits for the map to go idle; it fails on the old player.
  Checks: renderer, core, schema, knowledge and CLI tests, lint,
  `test:browser` (system Chrome 155), `check --visual` on Potomac (ok; the
  Linux goldens give the usual cross-platform warning on Windows), and
  screenshots matching between `file://` and HTTP. Not run: Linux goldens,
  Firefox and Safari. Next: owner decisions on V2, then step 5.0.
- 2026-10-23: Planned V2 in m2-visual.md (Wave 5, steps 5.0–5.5): a
  spike, a foundation commit (compiled 0.4.0, tier loading, altitude
  projection), then M (MapLibre columns, extrusions, change symbols,
  hexbins, morphs) ‖ N (deck.gl 9.4 tier via `@deck.gl/maplibre`, arcs,
  trips), then O (Potomac V2) ‖ P (flows example), goldens and scoring,
  and Q (skill pack, 0.3.0). Open owner decisions: MapLibre rather than
  deck.gl for columns (deck.gl draws at sea level under terrain),
  compile-time change values before M3, the flows dataset and a ≥ 80
  score target. Docs only; no checks run. Next: owner decisions, then
  step 5.0.

- 2026-10-23: Released 0.2.0 at the owner's request. Applied the
  changeset (all five packages 0.2.0, changelogs), then build, 276 tests
  (browser smoke included), lint and the tarball install smoke passed
  locally. Pushed `a519768`; release run 39912450817 passed `verify` on
  three OSes and published all five with the `latest` tag. The registry
  lists 0.2.0 as `latest` for each, and `npm exec mapbard@0.2.0` reported
  0.2.0 and listed the themes and layouts. Changesets made git tags on the
  runner only; none are pushed, as with earlier releases. Next: V2's
  detailed section in m2-visual.md.

- 2026-10-23: V1 closed. Pushed 28 commits to `main` at the owner's
  request. CI run 39910445623 passed: `verify` on ubuntu, macOS and
  Windows, and `visual` for both Potomac variants (24/24 goldens matched,
  worst difference 0; 0 errors; in-flight symbol warnings only, 6 offline
  and 7 tiles-unavailable per variant, as on Windows).
  Docs record V1 as closed. Not published; the 0.2.0 changeset waits for
  the owner. Next: V2's detailed section in m2-visual.md.

- 2026-10-23: Two CLI fixes found while the owner previewed Potomac.
  `preview` rebuilt forever (about 70% CPU per server) because the
  watcher did not ignore the renderer's `..<output>.next-*` staging copy;
  it now does, and a test saves one edit and asserts one rebuild. `lock`
  wrote profiles in a different key order from `build`, so alternating
  them moved `crs` in an unchanged lockfile; both now write schema order
  (core test added). Build, 276 tests (browser smoke included) and lint
  pass; `lock` and `check` leave both Potomac lockfiles unchanged.

- 2026-10-23: Step 4.4 (L). `capabilities` lists themes, layouts, motion
  options and visual-check readiness (it launches and closes a headless
  Chromium, about 0.7 s); a test asserts the lists match the schema enums
  the compiler accepts. Skill pack 0.2.0 with new `motion.md` and
  `layout.md`, every M2 diagnostic code with its remedy, and
  `check --visual` in the workflow. Package READMEs updated; a changeset
  bumps all five packages to 0.2.0 (not applied). Build, 275 tests
  (browser smoke included), lint and the tarball install smoke (via
  npmmirror) pass. No player change, so no visual run. Not pushed or
  published. Next: the owner decides on a push, which runs CI and the
  `visual` job (the last V1 condition), then a 0.2.0 release.

- 2026-10-23: Step 4.3 complete. The owner viewed both stories online in
  `preview` and scored atlas 77 and night 77 (place 13, encoding 16, motion
  9, attention 10, type 12, depth 8, polish 9 on each) and named no
  defects. Scores recorded in `docs/m2-scoring.md`. Docs only; no checks
  run. Next: step 4.4 (L).

- 2026-10-23: Step 4.3 scoring sheets in `docs/m2-scoring.md` (one per
  variant: evidence and known gaps for the seven quality-bar areas), also on
  a private page with captures and score fields. Fresh evidence: build;
  `check` clean on both; `check --visual` 0 errors on both at stub, offline,
  unavailable and live (6–8 flight symbol warnings, unchanged); offline
  frames p99 8.5 ms; core JS 409 KB gzip. Two runs side by side missed the
  15 s idle timeout mid-flight (1–2 errors); each rerun alone passed. Live
  and offline contact sheets and seven full-size captures inspected. No
  tests or lint run (docs only). Next: the owner scores both variants.

- 2026-10-22: Step 4.2 (J2 ‖ K in parallel worktrees, merged) and the
  goldens part of 4.3. J2: goldens with `--update`, `--network
unavailable`, size budgets, `--frames`, a `visual` CI job, and a fix for
  the style fallback stopping after two failed styles. K: atlas and night
  Potomac variants (four scenes; limits split into limits and scope),
  context colours from the theme, `maxRadius`, callout hiding, providers
  credited once, a compact phone notice rail, `TEXT_OVERFLOW_LIKELY`. Lead:
  flat terrain under stub, terrain 404s ignored in live, one non-gating
  warning for cross-platform goldens, Linux goldens made in Docker. Build,
  274 tests, lint, browser smoke and actionlint pass; `check --visual` has
  0 errors on both variants at stub, offline, unavailable and live (6–8
  flight symbol warnings); Linux goldens match in Docker; live captures of
  tint, hillshade, pitch and sky inspected. Frame probe p99 8.5 ms (run by
  the workers, not rerun after the merge). CI not run (no push). Next: 4.3
  scoring sheets and the owner's scores.

- 2026-10-22: Step 4.1 (J1). Visual QA moved into the CLI as TypeScript
  (`packages/cli/src/visual/`) behind `mapbard check --visual`, with a
  flight sweep, rest and flight phases, grouped `VISUAL_*` diagnostics,
  SwiftShader on every OS and `playwright-core` loaded only for
  `--visual`. Diagnostic codes for the rest of Wave 4 were added up front.
  `scripts/visual-qa.mjs` is a thin wrapper. Build, 241 tests, lint and
  browser smoke pass. On Potomac, rest findings are 0 at stub and offline (as
  before), and the sweep finds 19 at stub and 14 offline on the 2024 flight.
  The flags were ruled out as a cause (also 19 without them). A live run was
  done and a phone capture inspected. The frame probe was not rerun (no
  player change). Next: step 4.2, J2 ‖ K in parallel worktrees.

- 2026-10-22: Planned Wave 4 in m2-visual.md as four staggered steps: J1
  moves visual QA into `mapbard check --visual` with a flight sweep; then J2
  (goldens, budgets, tiles-unavailable run, CI job) and K (atlas and night
  Potomac variants, both kept) run in parallel; then goldens and owner
  scoring; then L. Owner raised the core JS budget to 450 KB gzip (MapLibre
  6.1 is 384 KB). Docs only; no checks needed. Next: run step 4.1.
- 2026-10-22: `fly-along` follows every part of its line features: parts
  form one network (ends within 25 m join; parts split where another ends on
  a vertex) and the camera takes the shortest route from the first feature's
  free end to the last's far end. On Potomac the longest straight jump fell
  from 9.8 km to 3.2 km (a real data gap); the old path kept as little as 25%
  of a segment and cut across whole meanders. Potomac's flight zoom is 9.4,
  which keeps QA clean with the new route. Build, 229 tests, lint and browser
  smoke pass; Potomac QA 0 findings (stub-online and offline); paths drawn
  and inspected. A flight sweep found pre-existing mid-flight overlaps (see
  Known issues). Next: Wave 4 (J, K, L).
- 2026-10-21: Closed the Wave 3 open items. The CLI-written lockfile keeps its
  own formatting (prettier ignores it). `reveal-from-overview` can frame
  named features, and Potomac's opening frames the river; graduated circles
  draw largest first. QA checks point symbols without a callout through
  `MapBardStory.symbols()`. Callout placement drops symbols beyond reach and
  indexes the rest on a grid. New `stagger` on play/loop layer tracks and
  callout fade tracks, used by Potomac. Root tests and lint ignore
  `.claude/` worktrees. Build, 225 tests, lint and browser smoke pass;
  Potomac visual QA has 0 findings (stub-online and offline); frame probe on
  Potomac p99 8.5 ms (desktop and phone); timed screenshots confirmed the
  stagger and callout fades. Corrected the root integration count (8; the
  earlier 23 counted worktree copies). Next: Wave 4 (J, K, L).
- 2026-10-21: Ran M2 Wave 3, staggered. A foundation commit moved the compiled
  spec to 0.3.0 with scene `motion` and an adapter frame hook; then H and I
  ran in parallel worktrees and merged. H: authored motion and presets,
  compiled camera/layer tracks, scroll progress over each card's rest phase,
  reduced motion and a pause control, QA captures at p = 0, 0.5 and 1. I:
  compiled callouts, collision-aware projected callouts, legends per
  technique, scale bars, north arrow, callout and map-control QA findings.
  Lead fix: phone camera padding clears the attribution and scale bars.
  Build, 229 tests, lint and browser smoke pass; Potomac visual QA has 0
  findings at 18 captures (stub-online, and offline with zero requests).
  Contact sheets and phone captures were inspected. Next: Wave 4 (J, K, L).
- 2026-10-21: Ran M2 Wave 2. D: theme presets resolved at compile time,
  generated theme.css, token-only style.css, bundled OFL fonts with licences.
  E: sidecar, overlay-cards and full-bleed layouts with a phone bottom sheet,
  panel rail, camera padding and responsive zoom; QA now flags edge-clipped
  targets. F: theme tint for OpenMapTiles and Shortbread layers, hillshade,
  sky and globe. G: five critic rules as check/build warnings; credits use
  resource names. Build, 148 tests, lint and browser smoke pass. Visual QA on
  Potomac: 0 findings (stub-online; offline with zero requests), plus
  overlay-cards/night and full-bleed/atlas variants; a live run with
  OpenFreeMap tiles and Mapterhorn terrain confirmed tint, terrain,
  hillshade, sky and pitch. Contact sheets were inspected. Next: Wave 3 (H, I).
- 2026-10-21: Wrote the M2 execution plan (docs/m2-visual.md, four waves) and
  ran Wave 1. A: visual QA capture script, readiness hook and occlusion
  geometry; the baseline on the old Potomac flagged the known card/legend
  collisions (6 findings). B: compiled legend titles, display units (ft³/s)
  and en-US class labels with exact-edge fallback. C: quantile,
  natural-breaks and manual classes, plus shared size scales; Potomac now
  uses graduated symbols on one shared size scale. Build, 121 tests, lint and
  browser smoke pass; QA ran on stub-online and offline builds, and the
  contact sheet and zoomed gauge crops were inspected. Next: Wave 2 (D–G).

- 2026-10-21: Owner follow-up to the M1 review. `preview` keeps serving when the
  first build fails and shows the diagnostics panel until a saved fix builds
  (checked in headless Chrome with screenshots). `init` and `add` reject
  non-ASCII names and IDs. Removed the worldwide-audience records. The root
  `test` script now runs through `scripts/test.mjs` with the invoking pnpm.
  Published `mapbard` and `@mapbard/core` 0.1.2 (`latest`) after three-OS
  release verification; `npm exec mapbard@0.1.2` reported 0.1.2 and rejected a
  non-ASCII `init`. Next: M2.
- 2026-10-21: M1 review fixes. `preview` no longer crashes on a malformed URL,
  serves media with real content types, serializes rebuilds and closes
  live-reload streams on Ctrl+C. A failed `add` removes its copied file, `add
--feature-id` names a unique property, and `add` outside a project returns
  `RESOURCE_MISSING` (exit 1, not 3). `--limit` no longer truncates nested
  arrays such as JSON Schema `required`, and envelopes report `truncated`.
  `check` reports placeholder credits together with compile diagnostics and
  every missing reference. Build, tests, lint and browser smoke pass. Ctrl+C
  shutdown was not exercised on Windows. Next: M2.
- 2026-10-21: Documented npm CLI skill installation and its Codex/Claude output
  paths in the package README. Confirmed the skill pack is bundled in `dist` and
  the CLI test covers installation; next: publish the README update in a future
  npm release.
- 2026-10-21: Expanded the five npm package READMEs with install and usage
  guidance, added descriptions and discovery metadata, and published 0.1.1.
  Build, 108 tests, lint and tarball install smoke passed locally; three-OS CI
  and release verification passed. Next: M2 visual engine.
- 2026-10-21: Three-OS CI and release verification passed. Published all five
  0.1.0 packages to npm using the GitHub `npm` environment secret; the four
  scoped libraries published first, then `mapbard` after the secret was updated.
  Confirmed registry tags and ran `mapbard@0.1.0 --version` through `npm exec`.
  M1 complete. Next: M2 visual engine.
- 2026-10-21: Retried three-OS CI after GitHub billing cleared. All jobs reached
  tests and failed on two PNG fixture dimensions; their committed blobs had lost
  the PNG signature carriage return. Removed inherited `eol=lf` from binary
  patterns and restored the two fixtures. Core's 52 tests pass locally and the
  staged PNG bytes match the local files. Next: rerun CI, then publish 0.1.0.
- 2026-10-21: Pushed release preparation to `main`; GitHub CI jobs were
  rejected before steps because of billing or spending limits. Created the
  `npm` GitHub environment and removed provenance from the private-repository
  release workflow. Checked registry: `mapbard` and `@mapbard/schema` returned 404. Local build, 108 tests, lint and tarball install smoke passed. Next:
  resolve GitHub billing, add a fresh npm secret, rerun CI, publish.
- 2026-10-21: Deferred the fresh Claude Code trial by owner direction. Prepared
  five public 0.1.0 packages, Changesets, three-OS CI, release workflow and
  external tarball install smoke; live OpenFreeMap style and vector tiles loaded
  in headless Chrome with an inspected screenshot. Build, 108 routine tests,
  lint and Windows pack smoke pass. Next: push for CI, configure npm ownership
  and secret, then publish 0.1.0.
- 2026-10-20: M1-E expanded the skill pack with a tested project-root workflow,
  format example, technique limits and diagnostic remedies. A direct CLI trial
  from raw Potomac files completed `init` → `add` → `inspect` → `lock` →
  `check` → `build`; it exposed an oversized `lock` response, now summarized.
  Fresh Claude Code trial was blocked by API `ECONNREFUSED` before any tokens
  or tool calls. M1-F added the migrated format 0.2 Potomac example, online and
  offline CLI builds, a quickstart, and a CLI test that authors a real layer.
  Added a Playwright smoke test for `file://` playback, scroll navigation,
  console errors, online host requests and zero offline requests. Build, 108
  tests and lint pass. Next: fresh-agent retry and M1-G release packaging.
- 2026-10-20: M1-C/D added the CLI binary and commands, JSON diagnostics,
  preview server, initial skill pack, MapLibre 6 IIFE/worker, provider catalog,
  fallback, terrain, attribution and offline mode. Build, 107 tests and lint
  pass; headless Chrome checked offline `file://` and a custom HTTP style;
  preview HTTP served page and worker. Public tile hosts were unreachable in
  this browser environment. Next: M1-E pack trial and M1-F example/smoke.
- 2026-10-20: M1-B added strict format 0.2 authored and lock contracts, JSON
  Schema export, normalized text hashes, resource profiles/statistics, stale
  lock detection, non-destructive 0.1 migration, and 0.2 compiler/player
  versions. Potomac and two-period fixture migration/compile checked; build,
  103 tests and lint pass. Browser `file://` check blocked by URL policy. Next:
  M1-C CLI and M1-D online basemaps.
- 2026-10-20: M1-A retired the legacy renderer, DashScope planner and importer;
  moved ingest fixtures and profiling to `inspect/`; fixed the renderer build
  and removed stale generated output during rebuilds. Build, 97 tests and lint
  pass. Next: M1-B format 0.2.
- 2026-10-20: Process reset. Stage/wave/gate plans, BUILD_LOG and the idea
  register archived to `docs/archive/2026-10-20-process-reset/`. New
  ROADMAP, M1 plan, visual engine plan and slim AGENTS.md written. Test fixtures
  moved from `docs/` to `fixtures/`. All 131 tests pass. Decisions: product
  first; CLI first; free keyless online basemaps (OpenFreeMap, VersaTiles,
  Mapterhorn/Terrarium terrain); retire legacy code; deck.gl + three.js for the
  visual engine, without Threebox. Next: M1-A.
- 2026-10-20: Owner decisions: publish to npm as `mapbard` (names unclaimed today;
  the owner must create the npm org and claim them), motion defaults with a
  layered override system, a CC0 starter asset pack plus user and community
  assets, and a tile fallback chain. Plans updated. Next: M1-A.
