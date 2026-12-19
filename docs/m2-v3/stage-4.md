# V3 Stage 4 — Acceptance and release

## Decisions and scope

On 2026-12-19 the owner accepted the [Stage 3 hardware result](stage-3.md#hardware-timings)
of 16.9 ms p99 on a 60 Hz display with the same blank-page measurement.
The 16.7 ms story target and probe exit criteria remain in place.
The owner also approved a credited subset of the U.S. Wind Turbine
Database v9.1. The [database homepage](https://energy.usgs.gov/uswtdb/)
states that downloaded data are public domain and requests acknowledgment.
Keep source data credits separate from the CC0 model credit.

The integration branch is `codex/v3-acceptance`. Both sessions start in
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

## Remaining checkpoints

Wave 4.2 covers isolated Linux captures, the visual CI matrix, live
terrain, installed Chrome timing and owner scoring of both Potomac
variants (at least 83/100 each). Wave 4.3 covers release preparation.
Push and publication require their own requests.
