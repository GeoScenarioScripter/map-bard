# V3 Stage 3 — Techniques

## Integration

The lead checkout is `codex/v3-techniques` from the accepted Stage 2
commit `7f12002`. The original checkout has overlapping three.js edits.
Leave it and the spike branches intact. Use the lead's verified merge as
the next common base. No publishing, push or changes to the Potomac
stories in this stage.

| Session | Scope |
| --- | --- |
| [3.1A](3.1a-particles.md) | Particle compiler, GPU drawing, focused tests and skill reference |
| [3.1B](3.1b-models.md) | Model compiler, instancing, lighting, focused tests and skill reference |
| [3.1C](3.1c-turbine.md) | Procedural CC0 turbine, offline verification, licence and rebuild instructions |

The lead integrates all three, verifies the shared compiler and runtime,
checks both Potomac variants against Stage 2 in both build modes, runs
the package suite, lint and installed tarballs, and checks the production
draws alongside the [F1–F9 controls](stage-2.md#stage-exit-matrix).
Compare existing Linux goldens without updating them.

## Wave 3.1 as built

2026-12-17. Integrated code at `ac4ce6c`, including session tips
`25f5523`, `5bb6986` and `49156c8`. The three.js tier is 171,679
bytes gzip against a limit of 204,800. Core is 416,804 bytes on Potomac.
`capabilities` lists both techniques, the three backend and phase.
Both themes in both modes compiled identically to Stage 2. Unused
assets remain absent from the payload. The failure tests now break a
real model or path reference and verify that the previous build and
compilation record survive.

- Windows, Node 24.12.0 and pnpm 9.15.0. Frozen offline install, recursive
  build, lint, tarball smoke, first-slice publication and turbine verifier
  passed. All 460 package and 15 root tests passed. All three Playwright
  tests passed across the suite and a targeted rerun.
- Retained the F1–F9 controls. In addition, tests build authored stories
  with the installed workspace CLI and check the actual production draws
  for movement and deterministic seeks. All 30 production and 30 probe
  captures matched across five opens at desktop and phone sizes for
  particles, raw models and meshopt models. Offline pages made zero
  remote requests. Mixed tiers, stub terrain, unavailable styles,
  cancellation, stalled draw and corrupt texture cases passed.
- Earlier runs caught obsolete expectations of pending support, a test
  referencing the wrong layer ID, a matcher unavailable in Vitest 2,
  and a phone probe with its red texel behind the arc. The mixed test
  now frames both meshes one zoom level closer. A new phone intro check
  initially selected both bookend cards. After selecting just the title
  panel, `node --test-name-pattern="V3 publication" tests/three.smoke.mjs`
  passed. The pause control now clears the phone title card. Inspected
  desktop and phone screenshots, including the mixed layers and intro.
- Linux, Playwright 1.64.1 Noble, Chromium 156.0.8078.4, no external
  network. Existing five-project offline and unavailable runs produced
  252 captures, 568 flight samples and zero visual findings. All 126
  offline goldens matched exactly. Reports and screenshots are local
  under `out/review/31/`. No existing golden changed.

## Wave 3.2 briefs

Use separate fresh worktrees. Both sessions build with the pinned
toolchain and a frozen lock. Commit tests and a session record locally.
The lead owns the STATUS log, integration checks, Linux capture schedule
and final hardware timings. Keep the [Stage 3 criteria](../m2-v3.md#stage-3--techniques)
and [size and timing limits](../m2-v3.md#v3-is-done-when) unchanged.

### 3.2A Gallery and visual QA

Own `fixtures/visual/gallery-three/`, renderer player changes for projected
model bounds, `packages/cli/src/visual/` except frame probes, their focused
tests and `docs/m2-v3/3.2a-gallery.md`. Build through the CLI. Use clearly
labelled synthetic observations, the credited turbine and terrain declared
in the manifest. Verify linked density changes, physical dimensions and
placement, rotor motion, and lighting across the four theme presets.
Exercise flat offline, stub DEM and unavailable-provider modes. Keep
offscreen, invisible and disposed instances out of the reported bounds.
Use rendered transforms for the model footprint, with an independent
computed or fill-based comparison. Check occlusion and callout placement
at both viewport sizes. Avoid per-frame model walks when no QA or
callout query needs them. The lead generates and verifies the new Linux
goldens after reviewing the captures. Existing baselines stay untouched.

### 3.2B Performance

Own the probe scripts under `scripts/`, frame-specific code and tests in
`packages/cli/src/visual/frames*` if needed, and `docs/m2-v3/3.2b-performance.md`.
Use the public build path and synthetic inputs for 10,000 particles and
1,000 turbines. Assert the actual compiled workload, running loops,
network isolation, browser and renderer identity. Check budgets in both
`build` and `check --visual`. Supply one reproducible command for desktop
and phone viewport frame intervals, with the 99th percentile measured
after warm-up. Report failures without relaxing the target. The lead
reruns this command in isolation on installed Chrome and checks that it
selected hardware WebGL. Keep phone emulation distinct from a physical
device test.
