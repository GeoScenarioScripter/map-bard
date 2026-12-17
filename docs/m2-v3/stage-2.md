# V3 Stage 2 — Foundation delivery plan

**Complete locally, 2026-12-17.** Read the
[V3 decisions](../m2-v3.md#owner-review) and [spike results](../m2-v3.md#12-results-2026-11-09)
first. The owner approved the decision table and recommendations on
2026-12-17. Work starts from `392b330` on `codex/v3-foundation` to preserve
the overlapping dependency edits on local main.

## Deliverable

A project can register and lock a local model. An application supplying
a validated compiled fixture can publish it offline. A browser test can
exercise the real tier, decoder, projection, clock and terrain with a
test draw. The public CLI continues to reject authored V3 draws until
Stage 3. No change to the two existing Potomac examples beyond their
compiled version. No package release or new golden images in this stage.

| Order | Who and branch                                | Deliverable                                                    | What consumes it                             |
| ----- | --------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------- |
| 1     | Lead                                          | Freeze baseline inputs and results at the approved main commit | Both wave reviews                            |
| 2     | [2.1A](2.1a-contract.md) · `v3/2.1a-contract` | Public types, validation, dispatch stubs, pin, test specimens  | Both 2.2 sessions                            |
| 3     | Lead                                          | Merge 2.1 and run the regression checks below                  | Record one common start commit for 2.2       |
| 4a    | [2.2A](2.2a-runtime.md) · `v3/2.2a-runtime`   | Publication, browser tier, renderer tests and budgets          | Integration and Stage 3 draw modules         |
| 4b    | [2.2B](2.2b-assets.md) · `v3/2.2b-assets`     | Local GLB reader, registration, freshness, assembly and CLI    | Integration and Stage 3 compiler modules     |
| 5     | Lead                                          | Merge both branches, connect the two halves, run acceptance    | Stage 3.1 may branch from the verified merge |

Rows 4a and 4b run concurrently. One worktree per session. Each session
commits focused changes with tests and appends its result to **its own
brief**. Only the lead edits the parent plan and STATUS log at merge.
A shared type change goes back through the lead, with both sessions
updated from the same commit. Do not add a private copy of a contract.

## Before 2.1A

1. Record owner decisions and inspect `git status --short --branch`,
   `git rev-parse HEAD` and `git worktree list`. The original checkout
   has uncommitted three.js 0.180.0 work in the renderer manifest and
   lockfile, an untracked probe and spike worktrees. Base all work on the
   committed tree. Leave that checkout intact. If its edits still overlap
   the pin, integrate on a clean lead branch, record its SHA and defer
   updating local main until the edits have been reconciled. Never stage
   the probe or merge a spike branch.
2. Use Node 20+ and pnpm 9.15.0. On a clean checkout run the baseline
   with a frozen install. Record versions and OS. Use the same fixtures,
   lock revisions, browser build and network modes before and after.
   The [CI workflow](../../.github/workflows/ci.yml) uses Linux for
   visual comparisons. Check the platform on each golden manifest.
3. In separate temporary copies of `examples/projects/potomac` and
   `potomac-night`, run `loadProjectV2` and `compileProject` from
   `@mapbard/core` with `STAGE1_CAPABILITIES` from `@mapbard/knowledge`.
   Save the parsed outputs for both `offline: true` and `false` outside
   tracked files. No network is needed to compile. Save hashes of
   authored files and locks, the capabilities JSON, tier filenames and
   compressed byte counts. A pre-existing failure belongs in the record.
4. Give the 2.1A session the base SHA. After review, give **both** 2.2
   sessions the 2.1 merge SHA and the same read-only fixtures. The spike
   sources are reference material accessible with `git show`. Do not
   depend on files under another worktree, untracked binaries or credentials.

## Integration design

**Shared contract amendment during 2.2.** The compiled resource table
does not identify the property used for feature IDs. For a model whose
data declaration uses `featureId.method: "property"`, the 3.1B compiler
must set `model.featureIdProperty` to that property. Omit it for native
GeoJSON IDs. Publication and drawing must resolve the declared key as
an own property and stringify safe integer IDs just as the core does.
Do not guess keys or fall back to row order. Existing stories and the
two native-ID panel specimens need no additional fields.

```text
mapbard.json + story.json + local GLBs
  → 2.2B read, hash, profile and compare to lock
  → LoadedProject.models (all registered)
  → compiler selects referenced IDs from resolved layers
  → Compiled.models (metadata) + PublicationInputs.modelBytes (binary)
  → 2.2A renderCompiled checks membership and hashes, produces text
  → writeCompiledBundle stages files, CLI checks freshness and swaps output
  → optional model data script → player → optional tier scripts → app
```

The [contract brief](2.1a-contract.md#shared-fixtures) defines the test
inputs. Tests must exercise three distinct paths.

- **Public CLI.** Copy a valid ordinary story, register a model and run
  lock, check and build. Unused assets affect the input snapshot and
  never the shipped tier, credits or payload. Add the authored V3 layer
  in a separate copy, refresh the lock and expect the pending capability
  diagnostic. Confirm no partial output and no advertised V3 capability.
- **Compiled publication.** The lead adds `tests/v3-foundation.test.mjs`
  to the explicit root list in `scripts/test.mjs`. Load the registered
  fixture with the public core API. Use the test builder to assemble a
  compiled story from the same inputs and actual hashes. Feed the
  resulting story and matching bytes through public renderer functions.
  Check actual files, hashes, credits and errors. No private cross-package
  imports or general-purpose compiler override. The root package currently
  has no direct schema dependency, so run `parseCompiled` assertions in
  a renderer test using that same builder.
- **Browser.** 2.2A runs the production IIFE registration and rejection
  cases separately from the probe build described in the runtime brief.
  The lead repeats probe runs with the bytes loaded by 2.2B. A successful
  probe alone cannot establish support for an authored technique.

## Regression checks after each merge

Run from the integrated checkout. The first command uses the committed
lockfile after the intentional dependency update. Use `corepack pnpm` if
needed to get the pinned version.

```sh
pnpm install --frozen-lockfile
pnpm -r build
pnpm test
pnpm lint
pnpm test:pack
node packages/cli/dist/bin.js --json capabilities
```

`pnpm test` includes browser smoke. `test:pack` installs tarballs into
a temporary consumer and may require registry access. Keep ordinary
tests offline. Fail the comparison if the capabilities result gains
any unsupported name. Compare the four Potomac outputs structurally
after checking the old version is 0.4.0 and the new one is 0.5.0 and
omitting only `compiledVersion`. Include input snapshots, scale values,
camera tracks, layer backends, diagnostics and network declarations.

Run the following on each Potomac project, substituting its path for
`examples/projects/potomac`. Use temporary project copies for mutating
builds. Keep the original goldens alongside each copy.

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac --json build --offline
node packages/cli/dist/bin.js --project examples/projects/potomac --json check --visual --network offline
node packages/cli/dist/bin.js --project examples/projects/potomac --json check --visual --network unavailable
```

Require exit 0, no unexpected warnings or errors and matching committed
Linux goldens for offline runs. Cross-platform skips are unverified.
Inspect both contact sheets, especially gauge visibility, controls and
phone framing. Never use `--update` to pass this stage. After 2.2, also
run offline and unavailable checks on `examples/projects/migration-flows`,
`fixtures/visual/gallery-maplibre` and `fixtures/visual/gallery-deck`.
Record the actual capture counts. Keep screenshots and JSON reports out
of authored inputs.

## Stage exit matrix

Run the browser rows at 1440×900 and 390×844 with SwiftShader from
`file://`. Use a fresh page per case. Check script order, actual file
list, request log, console and page errors. Explicitly expected errors
in negative tests must be asserted. For successful offline rows require
zero HTTP(S) requests. A phone viewport is emulation.

| ID  | Input or action                                                               | Expected evidence after 2.2                                                                                                                                 |
| --- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Original stories, then one unused registered GLB                              | No three script, payload or model footer. Legacy lock is stable without registration. Registered bytes affect the snapshot.                                 |
| F2  | Migration arcs and deck gallery trips                                         | Only deck is loaded. Existing legends, animation, captures and charges to the deck budget are unchanged.                                                    |
| F3  | Particle fixture with probe                                                   | Only three is loaded. No model payload. Camera and probe move together. Pausing freezes phase. Repeating the same seek after playback gives the same image. |
| F4  | Two model bindings to the same ID, raw and meshopt cases                      | One model row, one payload copy, one credit, one decode per digest per active tier, two independent bindings. Texture is visible.                           |
| F5  | Flat mixed story, reverse the order of first use                              | Each optional script loads once in deck-then-three order. A label remains over the probe. Both layers survive scene switches.                               |
| F6  | Stub DEM, then abort all declared providers                                   | Elevation refresh settles. Fallback displays its notice, keeps local layers and releases old listeners. No undeclared hosts.                                |
| F7  | Missing, duplicate, extra or mutated bytes, then a source edit during staging | Correct diagnostic and asset ID. Previous publication stays byte-identical. No compile record for the failed input.                                         |
| F8  | Broken decode, stalled repaint, dispose while pending                         | Prompt visible failure or cancellation as appropriate. No false ready result, no dangling wait and no stale draw after rebinding.                           |
| F9  | Installed tarballs outside workspace                                          | Renderer export resolves to the bundled three IIFE. A plain CLI publication excludes it. Test scripts and raw GLBs are absent from the package.             |

For F7 test byte membership directly at the publication boundary.
Use a registered but unused GLB in a normal CLI build for the staging
race. It participates in the lock even though its bytes are omitted.
Use a synthetic style containing a label for F5. The empty offline style
cannot establish label order. Reach a real rendered frame before comparing
pixels. For F3 and F4 compare five fresh pinned captures on one platform
at the existing pixel threshold 0.1 and minimum tolerance 0.0005.
Require a moving F3 control frame to differ inside the probe region.
Stage 3 owns technique-specific accuracy and load tests.

## Review record

### Baseline for both waves

The implementation base is `9e3a72f`, the approval-only change on
`392b330`. Local main retains the three.js 0.180.0 edits, untracked
probe and spike worktrees. Use the attached `codex/v3-foundation`
checkout for integration and its ignored `out/review/` for evidence.

- Windows 10.0.26300, Node 24.12.0, Corepack pnpm 9.15.0.
  Frozen install, recursive build, all 380 tests including Chromium smoke,
  lint and installed tarball smoke passed. The global pnpm shim initially
  stalled fetching its pinned version. Corepack and the local package
  cache worked. The first snapshot attempt preceded CLI build completion.
  All four snapshots were taken again after the build.
- The two unmodified examples were copied for every build. The atlas
  and night locks have revisions 22 and 9. Each compiled as 0.4.0 in
  both modes with three declared URLs online and none offline. Both
  offline builds issued the expected provider removal warning. No
  optional tier shipped. Core JS measured 416,313 bytes gzip.
- `baseline/` holds the CLI capabilities JSON, SHA-256 lists for each
  manifest, story, lock and golden manifest, and the complete public
  compiler results and build reports by theme and mode.
- Visual runs use the built packages and copied fixtures with the
  Playwright 1.64.1 Noble image, Linux Node 24.21.0 and SwiftShader
  Chromium 156.0.8078.4. The container has no network access. Both
  themes passed offline and with tiles unavailable. Each run captured
  24 images and 134 flight samples with zero visual findings. All 48
  offline comparisons were exact, with no remote requests. Each
  unavailable run intercepted two style requests. See
  `baseline/linux/<project>-<mode>/.mapbard-visual/captures/`.

### Wave 2.1 as built

Merged `v3/2.1a-contract` through `46f30c6` as `d8c0a53` on the clean
integration branch. [2.1A](2.1a-contract.md#as-built) records the
implementation commits, dependency licences, guard and fixture digests.

| Evidence | Result |
| --- | --- |
| Base and environment | `9e3a72f` plus the lead baseline note `ef9f26a`. Same Windows and Linux toolchains as the baseline. |
| Regression | Frozen install, recursive build, 394 tests (383 package, 10 root, one browser), lint and installed-tarball smoke passed. |
| Compatibility | Four public compiler results matched after verifying and removing only `compiledVersion` (0.4.0 → 0.5.0). The authored inputs, locks, golden manifests and CLI discovery JSON matched exactly. |
| Publication | Both themes in both modes shipped core only, 416,351 bytes gzip. Three network declarations online and zero offline. Only the expected offline provider warning. |
| Visual | 24 desktop and phone captures and 134 sweep samples per theme and mode. Zero findings, 48 exact offline Linux comparisons with zero requests, two blocked style requests per unavailable run. Contact sheets inspected under `out/review/21/linux/`. |
| Handoff | No outstanding merge failures. Both 2.2 sessions start from the same verified tree. F1–F9 follow the next merge. |

### Wave 2.2 as built

Both sessions branched at `d8c0a53` and incorporated the shared
feature ID amendment `fd6af81`. The lead merged [2.2B](2.2b-assets.md#as-built)
at `ee3619c` as `d73c5c1` and [2.2A](2.2a-runtime.md#as-built) at
`4e1089c` as `60137b6`. The integrated code and tests are at `d5a63eb`
on `codex/v3-foundation`. Local main and the spike worktrees are unchanged.

| Evidence | Result |
| --- | --- |
| Environment | Same toolchains, fixture revisions, viewports, browser and network modes as the baseline. Phone results are emulated. |
| Regression | Frozen install, recursive build, lint and installed package smoke passed. All 454 tests passed on Windows, including 437 package tests, 15 root integration tests and two browser tests. No limits or goldens changed. |
| Compatibility | All four compiler results again matched the original except for 0.4.0 → 0.5.0. The CLI discovery JSON and authored input hashes matched exactly. Only the expected offline provider warning appeared on the Potomac builds. |
| JavaScript | Gzip level 9 in bytes. Potomac core 416,457, deck 246,352, three 167,836. Combined 830,645. Each is within budget. |
| Linux verification | Five projects, 252 captures and 568 flight samples across offline and unavailable modes. Zero visual findings. All 126 offline comparisons exact, zero remote requests offline and two blocked style requests per unavailable run. All four Potomac contact sheets matched their baseline hashes. See `linux/<project>-<mode>/.mapbard-visual/captures/`. |
| Remaining checks | No unresolved Stage 2 failures. Hardware performance, live terrain, the technique gallery, dataset terms and owner scoring belong to later stages. No push, CI run or release. |

#### Stage exit evidence

The lead used the registered GLBs in the browser suite. The test now
always loads them with the public core API. The tests use the recorded
model digests from the project snapshot. The CLI-to-publication tests live in
`tests/v3-foundation.test.mjs`. Local reports, logs and screenshots are
under `out/review/22/` in the integration worktree.

| Case | Observed |
| --- | --- |
| F1 | Both Potomac locks survived an unchanged refresh byte for byte. Adding the panel changed the snapshot. Both themes, before and after registration, kept identical HTML with no model credit, payload or tier. Desktop and phone opened from local files with no errors or HTTP requests. See `f1/`. |
| F2 | The migration and deck gallery examples loaded deck alone. Arc and trip legends were visible. The budget remained 409,600 bytes. |
| F3 | Particle probes moved with the camera, stopped on pause and with reduced motion, and returned to the pinned frame. Projection error remained under 0.001 CSS px including resize and DPR 2. No model payload. |
| F4 | Two independent bindings per scene shared one credit, payload and decode for each raw or meshopt case. Both textures were visible. F3 and F4 produced 30 pinned screenshots with zero measured difference across five fresh pages per case and viewport. See `probe/`. |
| F5 | Both first-use orders loaded deck then three once each. A visible label stayed above the mesh. The deck group and three layer survived scene changes. |
| F6 | Stub elevation refreshed. Aborting styles left a visible fallback notice and local probe. The phone pause button cleared attribution. Terrain queue tests verified listener cleanup. |
| F7 | Missing, extra, duplicate and mutated byte slices reported `INPUT_STALE` with the model ID. Injected staging changes and recording failures preserved prior output hashes and compile history. Authored V3 attempts failed at the technique path without replacing the ordinary publication. |
| F8 | The production tier rejected pending draws. Tests covered corrupt texture decoding, a stalled repaint and disposal while work was pending. Failures reached the alert or cancellation path without a false ready signal. |
| F9 | Installed tarballs resolved the three IIFE including notices, excluded test probes and GLBs and omitted three from plain and deck-only builds. |

The pre-merge registration control failed as expected at `add` on 2.1.
The same case and four other integration tests passed in the merged
`corepack pnpm test` run. The session notes document the earlier
change-symbol timeouts under load and the initial mixed-layer ordering
failure. The complete merge suite passed on its first run with browser
captures scheduled separately from the package tests.

#### Terrain measurement

The original 32-query, 2 ms redraw loop missed the deadline in the
branch probe. The integrated queue yields after 96 queries or 5 ms per
animation frame and requests repaints at profile boundaries. With no
other test running, `node tests/three.smoke.mjs --terrain` measured
4,100 stub DEM points including idle refinement in SwiftShader.

| Viewport | Elapsed | Sampling callbacks | Cumulative callback time | Longest callback |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 7.82 s | 406 | 2,243.8 ms | 17.6 ms |
| Phone | 6.24 s | 319 | 1,652.3 ms | 24.1 ms |

Both runs settled within 10 seconds. The queue checks the time after
each query. The longest callbacks exceeded the scheduling target.
These measurements do not establish hardware frame rate.

#### Stage 3 handoff

Use `d5a63eb` plus this review record as the common code base.
Replace the pending compilers in `packages/core/src/compile/particles.ts`
and `models.ts` and the respective factories under
`packages/renderer/player/tiers/three/`. Enable each readiness list only
when its authored technique works. Keep the synthetic inputs in
`fixtures/v3-foundation/` for comparison with real draws and replace
pending-draw expectations as the techniques land. The GLB reader checks
metadata and byte ranges. Compressed geometry and pixel decoding remain
runtime checks. The final write checks detect intervening edits up to
replacement and do not provide a global writer lock.
