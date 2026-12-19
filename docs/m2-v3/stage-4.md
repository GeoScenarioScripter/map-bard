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

## Remaining checkpoints

Wave 4.2 covers isolated Linux captures, the visual CI matrix, live
terrain, installed Chrome timing and owner scoring of both Potomac
variants (at least 83/100 each). Wave 4.3 covers release preparation.
Push and publication require their own requests.
