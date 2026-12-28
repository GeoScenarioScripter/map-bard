# mapbard

## 0.6.2

### Patch Changes

- Retry transient Windows publication renames and keep the bundled skill in sync.

## 0.6.1

### Patch Changes

- The bundled authoring skill now matches the 0.6.1 CLI.
  The 0.6.1 packages fix malformed shared-scale diagnostics, distinguish
  documented metadata from measurements and clarify count traces. Phone
  sheets dock at the bottom and narrow desktop maps reserve space for the rail.

## 0.6.0

### Minor Changes

- 25c10a7: Bind published figures to verified observations. Opt into project and lock format
  0.3.0 for seven calculations, checked prose, scenario diagnostics and an optional
  offline evidence reader. The CLI adds check modes, explain, audit and copy migration.
  Existing 0.1 and 0.2 inputs remain readable. Rebuild from authored files with
  matching packages to use compiled spec 0.7.0.

### Patch Changes

- Updated dependencies [25c10a7]
  - @mapbard/schema@0.6.0
  - @mapbard/knowledge@0.6.0
  - @mapbard/core@0.6.0
  - @mapbard/renderer@0.6.0

## 0.5.0

### Minor Changes

- c85569b: Compare observations with swipe, synchronized maps or small multiples. Link
  map features to bars, slopes or sparklines, and use split or chapter layouts.
  The compiler checks observation identity and shared scales. Offline stories
  include comparison and chart scripts and styles only when used.

  Rebuild existing projects to generate compiled format 0.6.0. Authored
  formats 0.1 and 0.2 remain supported. Use matching versions of the CLI and
  libraries for visual checks and publication.

### Patch Changes

- Updated dependencies [c85569b]
  - @mapbard/schema@0.5.0
  - @mapbard/knowledge@0.5.0
  - @mapbard/core@0.5.0
  - @mapbard/renderer@0.5.0

## 0.4.0

### Minor Changes

- Add `flow-particles` and `model` with a shared three.js 0.186.1 (MIT) tier
  that ships only when used. Bind particle density to measured values, keep
  particle slots stable across comparisons and use `motion.phase` for repeatable
  captures. The Potomac examples distinguish discharge from illustrative motion.

  Register local, self-contained CC0-1.0 GLB assets with source credits and
  lockfile profiles. Render instances in metres with terrain placement,
  lighting and optional rotating parts. The Allegheny Front example compares
  three turbines using credited USWTDB records.

  Authored projects stay at 0.2.0. Rebuild publications for compiled spec
  0.5.0. The CLI reports both techniques and their backend, checks projected
  model bounds during visual review and installs the 0.4.0 authoring pack.

### Patch Changes

- Updated dependencies
  - @mapbard/core@0.4.0
  - @mapbard/schema@0.4.0
  - @mapbard/knowledge@0.4.0
  - @mapbard/renderer@0.4.0

## 0.3.0

These changes are included in 0.4.0. Version 0.3.0 was never published separately.

### Minor Changes

- 9dee09d: Add columns, normalized polygon extrusions, before/after change symbols, hexbins,
  origin–destination arcs and timestamped trips. Authored format remains 0.2.0 with
  optional height, width, comparison, aggregation and transition fields; compiled
  spec is 0.4.0 with explicit backends, traceable derived sources and grow, morph
  and trail tracks. The pinned MIT deck.gl 9.4.0 tier ships only for arcs and trips.

  Improve Potomac comparison contrast and phone column legibility, reframe its
  river flight to avoid panel collisions, and skip callout projection while no
  callouts are visible. Add a reproducible synthetic 1,000-feature morph probe.

  Recover idle waits when a loaded terrain map stops scheduling frames; readiness
  still requires MapLibre's idle event. Include the actual WebGL renderer and
  browser version in performance reports so software and hardware runs are distinct.

  Update the 0.3.0 authoring pack and package documentation; expose technique
  backends through capabilities. Owner V2 scores are 86/100 for both Potomac
  variants; hardware frame probes meet the 16.7 ms target on the reference laptop.

### Patch Changes

- Updated dependencies [9dee09d]
  - @mapbard/core@0.3.0
  - @mapbard/schema@0.3.0
  - @mapbard/knowledge@0.3.0
  - @mapbard/renderer@0.3.0

## 0.2.1

### Patch Changes

- ba91478: Publications opened from `file://` now draw their basemap and story layers.
  Browsers refuse a worker script from a `file://` URL, so the page loads
  MapLibre's worker source with a classic script and starts a classic worker
  from a Blob URL. `check --visual` no longer launches Chromium with
  `--allow-file-access-from-files`, so it sees `file://` pages as readers do.
- Updated dependencies [ba91478]
  - @mapbard/renderer@0.2.1

## 0.2.0

### Minor Changes

- 9f5fcee: M2 visual engine V1. Compiled publications move to spec 0.3.0, and format
  0.2.0 gains optional design fields: theme presets and token overrides,
  layouts with a phone bottom sheet, basemap tint, terrain hillshade, sky and
  globe projection, story and scene motion (camera presets, keyframes, layer
  and callout tracks, stagger, reduced motion), and `maxRadius` on size
  encodings and shared size scales. New classification methods (quantile,
  natural breaks, manual) and shared size scales. The player places callouts
  clear of panels and controls, draws legends, scale bars and a north arrow,
  and credits each basemap provider once. `check` and `build` report critic
  warnings. The CLI adds `check --visual` (occlusion, flight sweep, goldens,
  tiles-unavailable run, frame timing, size budgets) and `capabilities` lists
  themes, layouts, motion options and whether visual checks can run. The
  authoring skill pack is 0.2.0, with new motion and layout references.
  `capabilities` now returns capability IDs as `capabilities` and the compiled
  techniques as `techniques`.

  Fixes: `preview` no longer rebuilds in a loop on its own staging output,
  and `lock` and `build` write the lockfile in the same key order.

### Patch Changes

- Updated dependencies [9f5fcee]
  - @mapbard/core@0.2.0
  - @mapbard/schema@0.2.0
  - @mapbard/knowledge@0.2.0
  - @mapbard/renderer@0.2.0

## 0.1.2

### Patch Changes

- Harden `mapbard preview`: it survives malformed URLs, serves media with real content types, serializes rebuilds, exits cleanly on Ctrl+C, and keeps serving with an in-page diagnostics panel when the project has errors. `add` removes its copy when registration fails, accepts `--feature-id <property>`, rejects non-ASCII file names and IDs, and reports `RESOURCE_MISSING` outside a project; `init` rejects non-ASCII directory names. `--limit` now bounds only diagnostics and result lists, and JSON envelopes report `truncated`. `check` reports placeholder credits together with compile diagnostics and every missing reference. The npm README documents skill installation.
- Updated dependencies
  - @mapbard/core@0.1.2
  - @mapbard/renderer@0.1.1

## 0.1.1

### Patch Changes

- Add clear package descriptions, discovery metadata, and standalone npm README guides for all published packages.
- Updated dependencies
  - @mapbard/schema@0.1.1
  - @mapbard/core@0.1.1
  - @mapbard/knowledge@0.1.1
  - @mapbard/renderer@0.1.1
