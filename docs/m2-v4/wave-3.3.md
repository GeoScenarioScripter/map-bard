# V4 Wave 3.3 — Integrated reader checks

Local integration on 2026-12-22 through `51dbd1e`, based on
[Wave 3.2](3.2A.md) at `b9bb3a5`. The lead merged [visual QA](3.3A.md)
at `78c0cfe`, [both galleries](3.3B.md) at `04459d2` and
[interaction tests](3.3C.md) at `97120e4` in that order. The shared
runners now require both gallery projects. Stage 4 stories are unchanged.

## Reproduction

Use Node 24.12.0 and Corepack pnpm 9.15.0. Run from the lead worktree
with a fresh first-slice output directory. The full base run included
the CLI visual and browser tests. The final two commands are the
individual interaction probes. Run each alone.

```sh
corepack pnpm install --offline --frozen-lockfile
corepack pnpm -r build
corepack pnpm lint
corepack pnpm test
corepack pnpm test:pack
node examples/scripts/build-first-slice.mjs out/w33-first
corepack pnpm --filter mapbard test -- src/visual
node tests/v4.smoke.mjs
node --test scripts/v4-probe.test.mjs
node scripts/v4-probe.mjs
node scripts/v4-probe.mjs fixtures/visual/gallery-comparison
```

For the [comparison](../../fixtures/visual/gallery-comparison/README.md)
and [chapter](../../fixtures/visual/gallery-chapter/README.md) galleries,
use disposable copies and follow the [CLI matrix](../m2-v4.md#verification-matrix).
Archive each capture folder before the next check. Here is the PowerShell
sequence for a copy at `$project`, with `$archive` outside that project.
Use the installed Chrome executable in `MAPBARD_CHROME_PATH` for the two
frame probes. Local Windows images do not replace canonical Linux goldens.

```powershell
$cli = 'packages/cli/dist/bin.js'
node $cli --project $project check
node $cli --project $project build --out online
node $cli --project $project build --offline --out offline
foreach ($mode in 'offline','stub','unavailable','live') {
  node $cli --project $project check --visual --network $mode
  Copy-Item "$project/.mapbard-visual/captures" "$archive/$mode" -Recurse
}
node $cli --project $project check --visual --network offline --update
node $cli --project $project check --visual --network offline
node scripts/frame-probe.mjs "$project/offline" 1440 900
node scripts/frame-probe.mjs "$project/offline" 390 844
```

## Layout failures and fixes

- At 390 × 844 in the foundation project's three-panel scene, switch
  to 641 × 844 with doubled root text size. The player intermittently
  passed negative edge insets to MapLibre because the window resize
  arrived before its canvas observer. The primary canvas now resizes
  before applying the new panel padding. The browser suite includes
  this regression.
- At 640 × 844 and 844 × 390 the split comparison clipped the upper
  station behind the legend. The reference viewport treated the top
  rail as a full-height right column. The fix in `fa25096` preserves
  the available height in the zoom calculation. The comparison gallery
  uses zoom 10.55 for all three scenes to separate the phone marks.
  Playwright checks at 390, 640, 641 and 844 CSS pixels with device
  scale 1.5, including doubled root text at 390 and 641, found no
  remaining intersections with panel labels or the legend.
- At the endpoints the divider grip extended under the text column or
  offscreen. `51dbd1e` moved the grip inside the map without moving
  the divider line or changing the picking boundary. Playwright checks
  position and pointer access after Home and End. Rebuilt the player,
  repeated its type check, focused lint, formatting, the V4 smoke,
  comparison gallery matrix, five-run noise check and hardware probes.
  Inspected both phone endpoints again.

## Local results

- At `ac10ab7` the offline frozen install, recursive build, lint,
  `corepack pnpm test` (569 Vitest, four probe and seven browser tests),
  package smoke and first-slice build passed. Playwright Chromium
  156.0.8078.4 matched all 12 desktop and phone reference screenshots.
  The 11 earlier compiled payloads also matched Wave 2.3.
- The [interaction suite](../../tests/v4.smoke.mjs) covers the foundation
  and both galleries, including keyboard, emulated touch, pinned readings,
  cross-panel selection, reverse scroll, a four-panel stress case and
  simulated WebGL context loss. Across 20 mount cycles, maximum idle
  was 632.5 ms in the suite and 713.1 ms in the endpoint rerun.
- Both galleries passed `check`, regular and offline builds, and all
  four visual modes. Comparison had 28 states per mode and chapter 24,
  for 208 captures with zero findings. Both use local geography without
  a remote provider. Reviewed both contact sheets and selected states.
  Two split scenes and one chapter scene warned `TEXT_OVERFLOW_LIKELY`
  at 390 px. Scrolling exposes the remaining rows and credits.
- Each of the 52 offline states produced zero differing pixels over
  five Windows captures and a fresh comparison. Local evidence is under
  `out/w33-final/gallery-comparison-*` and `out/w33/gallery-chapter-*`.
  Canonical Linux goldens, remote CI and physical-phone checks remain
  outside this run.
- Final offline comparison scripts used 421,255 gzip bytes for core,
  3,548 for charts, 7,711 for comparison and 432,514 combined. All met
  the budgets. Core was 4,006 bytes above the earlier V3 Atlas baseline.
  The two stories have different data and optional tiers.

## Live terrain checks

The galleries use local geography. To check real providers, the lead also
ran `captureStory` with `network: 'live'` on the unchanged Atlas and Night
stories. During earlier concurrent work, SwiftShader reported three Atlas
idle timeouts and Night timed out waiting for two three.js frames. Stopped
an isolated software rerun after successive 15 s waits on Atlas. Repeated
the sweeps with hardware Chrome and kept the original deadline. The first
Chrome run had four Atlas idle timeouts, all in the opening scene. Night
stopped after three consecutive timeouts on the phone viewport.

A paired first-position check in Chrome also reproduced the timeout on
the archived Stage 2 Atlas publication. After 15 s, 16 requests remained
pending on Stage 2 and 25 on Stage 3, including Mapterhorn terrain in both.
The final Chrome rerun completed **both themes with zero findings**.
Each theme had 24 captures and 134 additional flight positions. Night
made 329 HTTP(S) attempts and waited at most 11,804 ms. Atlas made 328
attempts and waited at most 13,940 ms. See `out/w33-repeat-live` for the
reports, contact sheets and per-position waits. Live tile response times
remain variable.

## Hardware measurements

Installed Chrome 159.0.8154.110 on Intel Arc 140V via ANGLE D3D11.
Windows reported 2880 × 1800 at 60 Hz. The [earlier baseline](wave-1.2.md#baseline)
used 120 Hz. Phone means a 390 × 844 viewport on the same GPU.
The desktop viewport was 1440 × 900. Each p99 below covers 240 intervals
after 60 warm-up frames. Cold time includes first idle.

| Project and viewport |   Blank |  Scroll |   Swipe | Synchronized |   Cold |
| -------------------- | ------: | ------: | ------: | -----------: | -----: |
| Foundation desktop   | 16.9 ms | 16.8 ms | 16.9 ms |      16.9 ms | 510 ms |
| Foundation phone     | 16.9 ms | 16.8 ms | 16.8 ms |      16.8 ms | 626 ms |
| Comparison desktop   | 16.9 ms | 16.9 ms | 16.9 ms |      16.9 ms | 530 ms |
| Comparison phone     | 16.9 ms | 16.9 ms | 16.9 ms |      16.8 ms | 563 ms |

The 16.7 ms p99 gate failed in both runs. Both commands exited 1.
Local reports are `out/v4-probe/run-pZPY6P/report.json` and
`out/v4-probe/run-eV8Igv/report.json`. The V3 exception does not apply.

The isolated rerun after the grip change again exited 1 for each project.
The reports are `run-TxvisD` and `run-nosO9g` in the same directory.

| Project and viewport |   Blank |  Scroll |   Swipe | Synchronized |   Cold |
| -------------------- | ------: | ------: | ------: | -----------: | -----: |
| Foundation desktop   | 16.9 ms | 16.9 ms | 16.8 ms |      16.9 ms | 510 ms |
| Foundation phone     | 16.9 ms | 16.9 ms | 16.9 ms |      16.8 ms | 563 ms |
| Comparison desktop   | 16.9 ms | 16.9 ms | 16.9 ms |      16.9 ms | 496 ms |
| Comparison phone     | 16.9 ms | 16.8 ms | 16.9 ms |      16.9 ms | 531 ms |

The separate full-story scroll probes measured 16.9 ms p99 on both
chapter viewports. Comparison measured 16.9 ms on desktop and 17.0 ms on
phone. None of the four runs had an interval above 50 ms. Repeat the workload and blank probes
at the original 120 Hz before moving on to the flagship stories.
No thresholds or idle deadlines changed.
