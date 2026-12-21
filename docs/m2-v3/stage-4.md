# V3 Stage 4 — Acceptance and release

## Decisions and scope

On 2026-12-19 the owner accepted the [Stage 3 hardware result](stage-3.md#hardware-timings)
of 16.9 ms p99 on a 60 Hz display with the same blank-page measurement.
The 16.7 ms story target and probe exit criteria remain in place.
The owner also approved a credited subset of the U.S. Wind Turbine
Database v9.1. The [database homepage](https://energy.usgs.gov/uswtdb/)
states that downloaded data are public domain and requests acknowledgment.
Keep source data credits separate from the CC0 model credit.

The integration branch is `codex/v3-acceptance`. Both Wave 4.1 sessions started in
fresh worktrees at `256f8a9`, preserving existing edits on main.

## Wave 4.1 briefs

- **4.1A Potomac.** Own both `examples/projects/potomac*` projects and
  the 4.1A session note. Bind nearest-gauge reaches to the two years
  on the same ordered river path. Verify linked density, illustrative
  speed, labels, camera framing and the quiet limits scene.
- **4.1B Allegheny Front.** Own `examples/projects/allegheny-front`
  and the 4.1B session note. Compare true hub heights and rotor diameters
  with attributed positions, confidence and provenance. Identify
  illustrative heading, rotation and geometry. Verify online and offline
  builds and inspect desktop and phone captures.
- **Lead.** Own integration tests and shared fixes. Review assertions,
  play the examples and run the full checks after merging. The lead owns
  all goldens, the status log and the acceptance evidence.

## Wave 4.1 integration

The [two Potomac variants](4.1a-potomac.md) and the
[Allegheny Front example](4.1b-wind.md) were integrated from
`0e49a9c` and `677b66b`. The lead added integration tests for source
readings, particle continuity, timing, model selection, physical units,
ground scale and the phone rail. A narrower phone legend layout leaves
the dates and the particle qualification visible. Atlas gets a wider
ink centre with the same particle diameter and spacing.

### Terrain readiness

A rapid switch between the two Potomac years timed out in the stub
browser test, including on an isolated rerun. Tracing the published
story showed the terrain sampler waiting for software-rendered frames
to finish an obsolete profile before resampling at idle. The queue now
discards the incomplete pass at idle, retains the previous complete
profile and schedules settled chunks independently of frame rate.
Continuing to repaint on every animation tick still missed the deadline.
While the queue has work, phase updates now advance the clock without
requesting extra full-map repaints. Map movement, tile updates and
complete profiles still draw. The traced switch settled in about six
seconds. Both the 96-query / 5 ms chunk bounds and the 10 s and 15 s
readiness deadlines are unchanged.

### Checks after the merge

- Windows, Node 24.12.0 and pnpm 9.15.0. Frozen offline install,
  recursive build, lint, installed tarballs and the first-slice build
  passed. All 490 tests passed at `2752fe5`, including 465 package,
  18 integration, three workload and four Playwright tests. The first
  full run had reproduced the terrain timeout before the fix.
- Static checks and both online and offline builds passed for all three
  projects. The combined bundle is 589,547 bytes gzip, with 417,249
  bytes of core and 172,298 bytes in the optional three tier.
- The agents reviewed desktop and phone Playwright screenshots. The
  final Potomac stubs each passed 24 captures and 134 flight samples.
  The wind story passed 72 captures over offline, stub and unavailable
  modes. Final integrated reports live under the ignored `out/review/`.

## Wave 4.2 hardware checks

Measured offline publications serially with the public `probeFrames`
function, installed Chrome 159.0.8154.110 and Intel Arc 140V via ANGLE
D3D11. The display reported 120 Hz on 2026-12-19. Each viewport used
device scale 1. The 390 × 844 viewport emulates touch on the same laptop.
No physical phone was measured.

| Publication | Desktop p99 | Phone p99 | Mean fps, desktop / phone |
| --- | ---: | ---: | ---: |
| Empty page | 8.5 ms | 8.5 ms | 120 / 120 |
| Potomac atlas | 8.5 ms | 8.5 ms | 118 / 119.4 |
| Potomac night | 8.5 ms | 8.5 ms | 119.2 / 119.4 |
| Allegheny Front | 8.5 ms | 8.5 ms | 119.1 / 119.3 |

All four Potomac camera tracks also measured 8.5 ms p99 in both
variants and viewports. No interval exceeded 50 ms. The wind story
uses cuts between locations. See `out/review/frames.json` locally and
the [owner scoring sheet](../m2-scoring.md).

The ordinary `node scripts/three-probe.mjs` stress test also passed
without changing the threshold or disabling the frame cap. The empty
page, 10,000 particles and 1,000 turbines measured 8.5 ms p99 in both
viewports at 120 Hz. Local evidence is in
`out/three-probe/run-Gc9ate/report.json`.

## Wave 4.2 visual checks

Commit `308ed7d` adds Allegheny Front and gallery-three to the CI
visual matrix. The matrix now covers seven projects. Local Linux checks
used the Playwright 1.64.1 Noble image without external networking.
The updated examples and gallery-three passed offline and with
providers unavailable. Other existing projects were outside this run.

| Project | Offline comparisons | Unavailable captures | Live captures | Live flight samples |
| --- | ---: | ---: | ---: | ---: |
| Potomac atlas | 24 | 24 | 24 | 134 |
| Potomac night | 24 | 24 | 24 | 134 |
| Allegheny Front | 24 | 24 | 24 | 0 |
| gallery-three | 18 | 18 | — | — |

The three stories had zero measured noise across five runs. A fresh
offline pass matched all 90 baselines at the unchanged pixel threshold.
Of these, 88 PNGs matched byte for byte. Two night desktop end frames
differed in 38 and 19 pixels, by at most 8 out of 255 per channel.
No offline page requested a remote resource. The new baselines and
reports were reviewed under `out/review/linux/`.

On Windows all three final `check --visual --network live` reports had
zero findings across desktop and emulated phone. The first wind run
timed out on the initial desktop view of Mill Run. The first night run
was interrupted before producing a report. Rerunning both serially
passed on 2026-12-20 with the original timeout. Each river report
included 114 terrain URLs, and the wind story included 212. All 18
wind close-up captures checked one projected model. Inspected live
screenshots for river placement, legends, labels and rotor visibility.
Local reports are in `out/review/<project>-live/report.json`.

## Wave 4.2 acceptance

On 2026-12-21 the owner [accepted both Potomac variants](../m2-scoring.md)
at 88/100 each, compared with 86 in V2 and a target of 83. No defects
were named. The [remote CI checks](#remote-ci) followed the requested push.

## Wave 4.3 release preparation

Three parallel sessions started from the accepted integration branch
`codex/v3-acceptance` in separate worktrees. This split follows the
owner's request to delegate Wave 4.3.

- **4.3A** owns `skills/mapbard/` and `4.3a-authoring.md` in this folder.
  Check every example and diagnostic against the source and version the
  pack at 0.4.0 for authored format 0.2.0 and compiled spec 0.5.0.
- **4.3B** owns the root README, package READMEs and `4.3b-readmes.md`.
  Document the verified workflows, constraints, credits and compatibility.
- **4.3C** owns `tests/package.smoke.mjs`, focused CLI capabilities tests
  and `4.3c-tarballs.md`. Verify both three.js techniques using only
  installed packages, including model bytes, credits and optional tiers.
- The lead owns Changesets, integration, release verification and the
  status log. No version application to the working branch, tagging,
  push or publication is part of this wave.

## Wave 4.3 integration

The lead merged [4.3A authoring](4.3a-authoring.md) at `d65a8bc`,
[4.3B documentation](4.3b-readmes.md) at `5b7c012` and
[4.3C installed packages](4.3c-tarballs.md) at `00be795`. The combined
commit is `72f7f6c` on `codex/v3-acceptance`.

### Local checks

The frozen offline installation, recursive build, first-slice example,
lint and all 490 tests passed on Windows with Node 24.12.0 and pnpm 9.15.0.
That includes 465 package tests, 18 integration tests, three workload
tests and four Playwright browser tests. Repeated desktop and phone
viewport screenshots of particles and models matched exactly. Playwright
also verified decoding, theme lighting, terrain and Potomac scrolling.
No player code changed. The Linux goldens, live sweeps and hardware
timings are from Wave 4.2.

### Release rehearsal

The rehearsal kept the V3 Changeset separate from the active V2 entry. In a disposable local copy, Changesets 2.29.7
reported 0.3.0 for all five packages even with both entries active.
Applying V2 alone, then activating and applying V3, produced five 0.4.0
manifests and separate 0.3.0 and 0.4.0 changelog entries. The frozen
offline install and build passed. No lockfile change was needed.

The rehearsed CLI reported 0.4.0. Both Potomac variants and Allegheny
Front passed static checks and offline builds. Comparing all 14 files
per story with the accepted builds found only line-ending differences
in `style.css`. The installed-tarball smoke passed with the merged skill,
documentation and tests both on the integration branch and with all
five packages versioned to 0.4.0 in the disposable copy.

The rehearsal left the integration branch and the registry unchanged.

## Remote CI

The [first push](https://github.com/GeoScenarioScripter/map-bard/actions/runs/50763484010)
at `5400968` exposed two problems.

- Windows and macOS failed both stale-lock tests. Their simulated edit
  compared the temporary directory string with a resolved path. Different
  path casing reproduced both failures locally. In `fb74a44` the test uses
  the loader's resolved root and asserts that it reached the intended
  read. All 172 core tests passed locally with the lowercased temp path.
- Fifteen phone screenshots differed from the local Linux container.
  The pixels over tolerance were confined to the particle legend. The
  [runner captures](https://github.com/GeoScenarioScripter/map-bard/actions/runs/50764341143)
  showed different glyph spacing and line wrapping, with zero noise
  over five runs. After visual review, `abceb34` replaced three atlas,
  six night and six gallery-three phone baselines. All 66 comparisons
  across the three projects then passed against the CI captures.
  Manifests, thresholds, player code and deadlines were unchanged.

The capture workflow also recorded a 15 s timeout in the Ubuntu Potomac
scroll test with stub terrain. That test passed on the original push.

The [next push](https://github.com/GeoScenarioScripter/map-bard/actions/runs/50766348568)
passed all seven visual jobs, including all 168 screenshot comparisons
and the unavailable-provider checks. Windows and Ubuntu passed. The
macOS run passed the test suite but found another path alias in
`test:pack`. Node resolved the installed renderer beneath `/private/var`
while the test expected `/var`. Commit `9d589da` resolves the temporary
directory before creating the consumer. The local offline tarball test
passed with an aliased temporary path and still checks the exact file.

The [final push](https://github.com/GeoScenarioScripter/map-bard/actions/runs/50767951810)
at `9d589da` passed all ten jobs. The Ubuntu scroll test timed out
on the first attempt and passed on the same commit when only the
failed job was rerun. Three consecutive isolated Playwright runs on
Windows also passed. The cause of the intermittent timeout remains open.

Windows, macOS and Ubuntu passed build, tests, lint and the installed
tarball checks. The seven Linux visual jobs passed all 168 comparisons
and the unavailable-provider checks. The largest difference was 0.0404%
on atlas, within the unchanged 0.05% limit. V3 closed on 2026-12-21.

## npm release

On 2026-12-21 the owner requested 0.4.0 as `latest` for all five packages.
The release branch applies the V2 Changeset locally, then activates and
applies the V3 Changeset. The single release commit includes both sets of
changelog entries. Only 0.4.0 goes to the [npm workflow](../../.github/workflows/release.yml).
The intermediate 0.3.0 has no separate package publication.
