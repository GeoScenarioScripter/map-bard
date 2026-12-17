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
