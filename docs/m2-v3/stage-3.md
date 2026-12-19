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

Use separate fresh worktrees. All three sessions build with the pinned
toolchain and a frozen lock. Commit tests and a session record locally.
The lead owns the STATUS log, integration checks, Linux capture schedule
and final hardware timings. Keep the [Stage 3 criteria](../m2-v3.md#stage-3--techniques)
and [size and timing limits](../m2-v3.md#v3-is-done-when) unchanged.

### 3.2A Model bounds and visual QA

Own player changes for projected model bounds, `packages/cli/src/visual/`
except frame probes, their focused tests and `docs/m2-v3/3.2a-gallery.md`.
Keep offscreen, invisible and disposed instances out of the reported bounds.
Use rendered transforms for the model footprint, with an independent
computed or fill-based comparison. Check occlusion and callout placement
at both viewport sizes. Avoid per-frame model walks when no QA or
callout query needs them.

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

### 3.2C Gallery fixture

Own `fixtures/visual/gallery-three/` except goldens and the
[fixture record](3.2c-fixture.md). Build through the CLI using clearly
labelled synthetic observations, the credited turbine and terrain declared
in the manifest. Verify linked density changes, physical dimensions and
placement, and rotor motion. Exercise flat offline, stub DEM and
unavailable-provider modes on desktop and phone. The lead checks lighting
across all four presets, reviews the captures and generates and verifies
the new Linux goldens. Existing baselines stay untouched.

## Wave 3.2 as built

Integrated locally on `codex/v3-techniques` from `1b3cca0` on 2026-12-17.
[3.2A](3.2a-gallery.md) added model bounds and QA at `b9679c2`,
[3.2B](3.2b-performance.md) added the performance probes at `2766fb9`
and [3.2C](3.2c-fixture.md) delivered the synthetic
[Water and wind gallery](../../fixtures/visual/gallery-three/README.md)
at `17440de`. The lead kept the night preset and set its light intensity
to 0.28 for higher contrast on the blades. The lead committed the new
baselines in `eca3858`. No existing baseline changed.

### Integrated checks

- The browser test builds an unmodified turbine with each preset and
  checks the shaded colour against the GLB diffuse factor and hemisphere
  light. It first found zero correct pixels in editorial-light. Disabling
  three.js colour management alone left its final sRGB conversion active.
  Explicit linear output and sampling colour textures directly restored
  the expected result for all four themes.
- The gallery caught a pause button covering wrapped phone credits and
  stale or invalid scale values after jumping from the river to the
  towers on stub terrain. The player measures the attribution area and
  refreshes the scales after terrain draws. Verified both fixes in
  desktop and phone screenshots. QA uses the projected vertices of each
  visible instance on demand. Its rectangles include gaps between blades
  and cannot detect occlusion by terrain or another mesh.
- On Linux, Playwright 1.64.1 Noble and Chromium 156.0.8078.4, Docker
  network disabled. All 18 new goldens had zero noise across five runs
  and matched exactly on a fresh offline check. Offline, stub terrain
  and unavailable providers each passed 18 captures with zero findings.
  The offline page made zero remote requests. The expected offline
  warning records removal of the online basemap and terrain.
- Windows frozen install, recursive build, lint, package smoke and the
  first-slice publication passed. Both Potomac variants compiled
  identically to Stage 2 in both build modes. All 486 tests passed,
  including 464 package, 15 root integration, three probe and four
  browser tests. All 60 pinned production and probe captures repeated
  exactly.
- `build` and `check --visual` both report 417,249 bytes core, 172,226
  bytes three tier and 589,475 bytes combined, gzip. Each stays below its
  limit. The probe's three workload and budget tests now run in
  `pnpm test`.

### Hardware timings

The lead ran `node scripts/three-probe.mjs` alone with installed Chrome
159.0.8154.59 on Intel Arc 140V, ANGLE D3D11. Both display adapters
reported 60 Hz. Each sample follows 60 warm-up frames and uses 240
animation-frame intervals. Phone means the 390 × 844 viewport on
the same GPU. The blank page measures scheduling at each viewport.

| Sample | Desktop p99 | Phone p99 | Uncapped desktop | Uncapped phone |
| --- | ---: | ---: | ---: | ---: |
| Blank page | 16.9 ms | 16.9 ms | 31.9 ms | 32.1 ms |
| 10,000 particles | 16.9 ms | 16.9 ms | 1.4 ms | 1.9 ms |
| 1,000 turbines | 16.9 ms | 16.9 ms | 1.9 ms | 2.0 ms |

**Accepted by the owner on 2026-12-19.** The owner accepted 16.9 ms
because the blank page measured the same at 60 Hz. The probe and
its threshold are unchanged. The normal command exited 1 twice. All four
workloads and both blank controls averaged 60 fps with 16.7 ms median,
16.8 ms p95 and 16.9 ms p99, above the 16.7 ms p99 target. No interval
exceeded 50 ms. Each workload registered 240 phase changes, 240 particle
draws or 960 instanced turbine draws and zero remote requests. The final
standard report is `run-kxtYgk`. This decision applies to the Stage 3 synthetic runs only.

The last two columns come from the separate `--uncapped` diagnostic
(`run-Yfe9Br`). Removing Chrome's frame cap changes scheduling for both
the idle page and active WebGL pages. These intervals measure neither
displayed frame rate nor GPU execution time and cannot pass the gate.

Reports are local under `out/review/32/` and `out/three-probe/`. The
Linux gallery files are under `out/review/31/linux/gallery-three-*`.
No physical phone, live terrain, remote CI, push or publishing in this
wave. The owner approved the credited USWTDB v9.1 subset on 2026-12-19.
