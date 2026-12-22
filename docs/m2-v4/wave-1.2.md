# V4 Wave 1.2 feasibility evidence

The three prototypes use [the Wave 1.1 brief](../m2-v4.md#wave-12--three-independent-prototypes)
at `23900a2482c4ec1bc2d3b114d51f87618cfafd87`. This is a local experiment.
The shipping player, compiled format, project files and dependency versions are unchanged.

## Baseline

The lead checked a clean worktree before building. Windows, Node 24.12.0, Corepack pnpm 9.15.0,
Playwright Core 1.64.1 and installed Chrome 159.0.8154.110. Hardware runs used the default
ANGLE D3D11 path on Intel Arc 140V at 120 Hz. The phone results are viewport emulation.

After the [base commands](../m2-v4.md#base-commands), run `node scripts/three-probe.mjs`
for its two blank controls and `node scripts/frame-probe.mjs examples/projects/potomac/offline 1440 900`
for scroll. Repeat scroll at 390 × 844 and with `potomac-night`. Set `MAPBARD_CHROME_PATH`
to the installed Chrome executable. Hardware runs finished before parallel builds began.

| p99 interval       | Desktop |  Phone |
| ------------------ | ------: | -----: |
| Blank, 240 samples |  8.7 ms | 8.8 ms |
| Atlas scroll       |  8.8 ms | 8.8 ms |
| Night scroll       |  8.8 ms | 8.8 ms |

Both themes used 417,249 gzip bytes of core scripts and 172,298 bytes of three.js,
589,547 bytes combined. The final V4 limits still apply. A p99 below 16.7 ms does
not rule out occasional stalls.

## Baseline captures

The lead built both authored examples online and offline and ran the CLI's
`captureStory` and `writeContactSheet` under Playwright with SwiftShader.
All eight passes completed with zero findings, 24 screenshots and 134 additional sweep
positions each. The capture script counted every HTTP(S) request event, including stub
responses and intentional aborts. It measured wall time around each Playwright evaluation of
`waitIdle`, including the transport overhead. Each row has 158 waits, or 160 with the two
additional fallback checks. p95 uses the sorted element at zero-based index floor(0.95 × n).

| Theme | Network     | HTTP(S) attempts | Unique URLs | p95 wait (ms) | Max wait (ms) |
| ----- | ----------- | ---------------: | ----------: | ------------: | ------------: |
| Atlas | Offline     |                0 |           0 |           637 |         1,078 |
| Night | Offline     |                0 |           0 |           728 |         1,373 |
| Atlas | Stub        |              213 |         115 |         2,318 |         8,033 |
| Night | Stub        |              213 |         115 |         3,098 |         9,950 |
| Atlas | Unavailable |                4 |           2 |           611 |           692 |
| Night | Unavailable |                4 |           2 |           627 |           678 |
| Atlas | Live        |              328 |         203 |         4,559 |         7,951 |
| Night | Live        |              329 |         203 |         4,525 |         8,505 |

The capture jobs overlapped other checks and workspace setup. Treat these waits as observations
under load. The Ubuntu [intermittent stub timeout](../STATUS.md#known-issues) remains open.
The local archive in the lead worktree is `out/spikes/v4/baseline/`. Each
`<project>-<network>/` directory contains `report.json`, `contact-sheet.png`,
`observations.json` and individual captures. The CLI refreshed the last compile story
hashes on build. The lead restored the two tracked lockfiles after measurement.

## Reproduction

These local branches contain the source and their own handoffs under `docs/m2-v4/`.
Use a separate worktree per branch with the frozen install and recursive build. Run the
commands one at a time with the same Chrome executable as the baseline.
The lead retained only documentation on `codex/v4-12-baseline`.

| Branch                | Source commit | Command                             | Handoff   |
| --------------------- | ------------- | ----------------------------------- | --------- |
| `codex/spike-v4-1.2a` | `37d1739`     | `node scripts/v4-panels.mjs --live` | `1.2A.md` |
| `codex/spike-v4-1.2b` | `4f9e4e3`     | `node scripts/v4-charts-spike.mjs`  | `1.2B.md` |
| `codex/spike-v4-1.2c` | `8d5dc38`     | `node scripts/v4-layout.mjs`        | `1.2C.md` |

The panel command fetches Mapterhorn terrain. Omit `--live` for a local run with
simulated provider failure and recovery. Keep the run directory each command prints.
The chart command reuses its output directory. Open the two HTML previews in
`out/spikes/v4/1.2B/` or compare `{atlas,night}-phone.png`, `-selected.png`,
`-Home.png` and `-End.png` in that order.

### Charts

All 24 station selections reached the correct visible counterpart across both themes,
viewports and divider endpoints. Reversing the second source preserved all six values.
Missing, repeated, swapped or displaced stations and null values failed validation.
An injected HTML label remained text. Forced colors, focus, touch, map-to-row selection,
pinning and Escape worked with no HTTP requests. These tests use local river geometry
with DOM targets on a flat projection. A real map still needs hit testing at the seam.

Paired bars kept both dates and magnitudes readable. The shortest bar had to reach
2 CSS px without inflating it or moving the zero baseline. The minimum chart-only
space was 239 × 232 in atlas and 262 × 232 in night. The two closest slope endpoints
were 1.44 px apart and needed displaced labels. An omitted middle sample in the
fictional ordered-site fixture produced a gap. SVG and HTML sufficed. The prototype
function and styles, including the map stand-in, measured 3,672 bytes gzip.

### Layouts

The independent rerun `1.2C/run-397r4f` exercised split and chapter at five sizes.
It paired normal text with ordinary motion and doubled root text with reduced motion.
All 60 forward captures matched direct seeks byte for byte. Chapter titles had their
own stops in both directions. Keyboard reset and navigation worked. Horizontal touch
drags moved the cut 100 px without scrolling. Vertical drags scrolled the page
without moving the cut.

At 641 px the 50% reserve leaves 320.5 px for the map. A midpoint at viewport
x = 480.75 produced a one-channel difference on repeat. Snapping the common cut to
481 while preserving exact endpoints fixed this without changing tolerance.
Use one measured geometry snapshot for camera, panels, clips, controls and QA.
The thumb should clear Point of Rocks and allow taps on visible symbols.

### Chart space in the split prototype

The layout's text table was 193.125 px high at ordinary text size. The lead opened
the layout capture with `?layout=split&scale=1`, pinned `swipe`, waited for fonts,
then set `figure { min-height: 232px }` to reserve the full chart height from 1.2B.
The last two columns measure the article's scroll height minus client height before
and after adding `article { padding-block: 8px }` and `article p { margin-block: 6px }`.
The chart and map dimensions stayed fixed.

| Viewport   | Free map (CSS px) | Chart width (CSS px) | Extra scroll | Compact spacing |
| ---------- | ----------------- | -------------------: | -----------: | --------------: |
| 1440 × 900 | 720 × 804         |               604.81 |            0 |               0 |
| 390 × 844  | 390 × 393.53      |               358.81 |           24 |               0 |
| 640 × 844  | 640 × 393.53      |               588.81 |           23 |               0 |
| 641 × 844  | 320.5 × 748       |               269.25 |            0 |               0 |
| 844 × 390  | 422 × 294         |                354.5 |           26 |               0 |

At 390 px wide the default spacing left 8.3 px of the chart box below the sheet.
Compact spacing left 9.7 px clear. This measures reserved space only. Repeat with
the actual chart, credits and both fonts in production. At 200% the original phone
table already needed 376 px of internal scrolling. Keep the last row reachable.

### Panels

The isolated rerun `1.2A/run-xY0AD5` covered both themes at both viewport sizes.
The timings below show the range from mount to idle and the worst frame percentiles
over four cases per row. Each case warmed up for 20 frames and sampled 240 intervals.
The swipe probes moved the cut, the synchronized probe panned and zoomed, and the
grid probes scrolled the underlying story. Four panels repeat the two labelled dates.

| Mode                            | First complete draw (ms) | p95 / p99 (ms) | Additional WebGL contexts |
| ------------------------------- | -----------------------: | -------------: | ------------------------: |
| Two clipped maps, flat          |                  339–361 |      8.6 / 8.8 |                         2 |
| Projected circles, flat         |                  320–330 |      8.6 / 8.8 |                         1 |
| Synchronized maps, flat         |                  327–341 |      8.6 / 8.8 |                         2 |
| Four live maps, flat            |                  359–388 |      8.7 / 8.8 |                         4 |
| Four views of one local context |                  318–323 |      8.6 / 8.7 |                         1 |
| Two clipped maps, live terrain  |              2,891–4,723 |      8.7 / 8.8 |                         2 |
| Projected circles, live terrain |                  522–818 |      8.6 / 8.7 |                         1 |

Dual maps ran before the projected circles in every terrain case. Network and
cache order limit any cold-start inference. Both used real Mapterhorn elevation
and local geographic context. Paired flat movement showed zero relative drift
with 320 camera propagations per case. Mirrored events did not propagate again.
During terrain settling dual-map drift peaked at 0.686 CSS px. Across 0, 25, 50,
75 and 100% and a cut through Point of Rocks, uncut circle centres were within
0.569 CSS px of their projections. No sampled solid pixels exceeded the clip mask
with the one-pixel antialias allowance.

The prototype left the V3 map mounted behind the comparison. The maximum was five
map canvases including V3. All 80 extra teardown cycles returned to one canvas,
zero extra contexts and zero tracked comparison listeners. Stale callbacks were
dropped. Both panels fell back on one injected style failure, then recovered on
re-entry. A forced context loss restored all three gauges. V3 particle draws resumed
on reverse navigation. These observations cover the measured listeners and contexts
only. The production player still needs to prove reuse, picking and disposal.

## Verification limits

Frozen install, recursive build, first-slice build, project checks, both publication
modes, lint, the full suite (490 tests including four browser tests) and installed
tarball smoke passed locally. Under overlapping load three browser tests and the
package smoke timed out. Reruns kept the original deadlines and preferred cached npm
packages for the pack test. The lead then reran all three prototype commands serially.
The independent sessions used separate fixtures. No production integration, Linux
golden update, remote CI, physical phone or owner acceptance is claimed.
