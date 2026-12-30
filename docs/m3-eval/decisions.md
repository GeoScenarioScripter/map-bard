# Experiment execution decisions

## 2026-12-29 · Model matrix revision (5 × 2 cloud API)

- By owner direction, dropped Claude models and local self-hosted Qwen3-Coder in favor of a five-series × two-tier (10-slot `M1`–`M10`) cloud API matrix on release `0.6.2` and `v2.1` references: Series A Google Gemini (`gemini-4-carbon`, `gemini-4-hydrogen`), Series B OpenAI (`gpt-6.3-astra`, `gpt-6.1-terra`), Series C Z.ai GLM (`glm-5.4`, `glm-5.3-flash`), Series D Alibaba Qwen International (`qwen4-max`, `qwen3.8-flash`), and Series E DeepSeek (`deepseek-v4-pro`, `deepseek-flash`).
- Confirmatory counts scale to 1,638 authoring runs (1,560 primary + 78 `C2.5` on `M1`–`M2`), 546 repeat-1 offline revisions, and 520 crossed expert specimens (52 blinding guesses per rater). All ten slots require live metadata preflight (`0/10` verified), one-turn transport smoke checks, and separate P8 / human blinding / owner approval before `eval-protocol-v1`.

- [Offline review](3.11C-analysis.md#ten-model-rehearsal) found limited sensitivity with six independent tasks (13.9% at 0.8 SD). Completed the benchmark expansion from `out/m3/expansion/` by authoring 18 additional strictly unseen tasks (`T14`–`T31`, 5 non-WDI + 13 WDI with 12 polygon tasks and 2 $N \ge 8$ trend tasks), raising unseen clusters to **24** (`T6, T9, T10–T31`, 87.5% planning sensitivity at 0.8 SD, $\alpha = 0.05/4$) and total tasks to **31** (`T1`–`T31`, 379 manifested files, 341 claims, Manifest SHA-256 `45b282f9e8b794be31c644ac61db9bf5f22a63a9f4871a9a9101429691de7be5`). Confirmatory counts scale to **3,906** authoring runs (3,720 primary + 186 `C2.5` on `M1`–`M2`), **1,302** repeat-1 offline revisions, and **1,240** crossed expert specimens (124 blinding guesses per rater). M7 uses the published implicit cache price. M8 remains unpriced pending International console evidence. No provider calls or human sessions took place.

## Wave 3.11

- On 2026-12-27 the owner asked for delegated work and deferred 144 Hz closure until the reference machine is available. Keep the RTX 4070, blank control and 16.7 ms p99 threshold. No timing claim or release sign-off follows from the local 0.6.2 freeze.
- The owner approved a separate baseline commit for the December 27 hardening. It is recorded in `6c0a0d5`. The new package work follows it.
- The owner requires M1 to stay blocked pending a verified supported replacement. [Live access](3.11D.md) and P8 remain open. The proposed statistical margins, revised layout brief, transport thresholds and protocol still need review.

## Wave 3.10

- On 2026-12-26 the owner authorized the subscription-backed neutral qualification and P7 matrix. The first neutral attempt rejected a CLI transport notice. A fresh attempt passed after the harness recorded that notice explicitly.
- [Hold Stage 3](3.10A.md). The first period ended with five worker faults at the 900-second deadline. Preserve the sealed archive and all failed attempts. No P7 resumption, selective retries, pooling or protocol tag. Keep Stage 4 locked.
- The Windows child cleanup and neutral checkout fixes apply to future runs. Resolve connection delays before a new cohort. The [model preflight](3.10C-blinding-and-models.md) verified no live slots. Pins are unchanged. Independent human review and final owner sign-off remain open.

## Wave 3.9

On 2026-12-26 the owner explicitly approved all four [pre-wave decisions](wave-3.9.md#pre-wave-prerequisites-lead).

- Adopt the v2 shared layout brief and syntax supplements with SHA-256 `d646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4`. Preserve P6's v1 inputs for replay.
- Accept the [C1 fairness review](3.7C-fairness-and-sampling.md) and [distance-scale addendum](3.8A.md#c1-fairness-addendum). The scripted estimates establish feasibility only. Equal author effort and completion within 900 seconds remain unverified.
- Use `sequence` frame sampling and the v3 chrome cue screen. Human blinding remains open.
- Freeze the five 0.6.1 packages locally. No npm publication, live pilot, paid study runs or protocol tag in this wave.

## Wave 3.2

- [Pilot gate failed](3.2A.md). Keep all 25 attempts, disclose T4/T5/T7/T8 exposure and separate P1 from future work. The independent methods agent verified the run and terminal hashes. The visual agent found no map in the 36 captured frames. These are technical reviews only. No participant or external expert result exists.
- No immutable tag and no Stage 4. An unexercised linter has no measurable false-positive rate. The metadata check used twenty explicit missing-output placeholders. A recognizable partial shell against a missing page undermines blinding. Use [the replacement procedure](3.2A.md#replacement-pilot) with qualified compute and a new model identity.

## Wave 3.1

- Both sessions started from `8d6341e`. The lead merged [3.1A](3.1A.md) at `b171be0` and [3.1B](3.1B.md) at `e88c861`. See the [amended scope](../experiment-readiness.md#scope-after-the-wave-31-methods-review). The engineering and methods reviews below are independent agent assessments. Neither measures human preferences, consent or scientific outcomes.
- The engineering review found an imperative baseline disadvantage. Browsers could not fetch GLBs on file URLs. `ef169aa` supplies unchanged GLB bytes as base64 strings in every transformation and exports the MIT meshopt decoder already in the same three.js release. The first load test failed without it. The updated rehearsal parsed nonempty turbine and chamber meshes at actual 1440 and 390 CSS pixel widths. This checks decoding only. The C1 map rendered real gauge features through the local worker in both viewports. No remote assets were required. Align mobile emulation, drop the general CLI walkthrough, require clean derived-file replay and record control state changes separately from dispatched events.
- The [recheck](3.1A.md) supported pilot fairness after those corrections and local inference preflight remains required. The new vendor inventory SHA-256 is `9543f76ea4ab17c22d2e86865c04384301d01213d855ab45d927a57bc4068b51`. The installed package inventory remains `3c7e529873f276d1fa3fb39a6be6527e12e1157feeb3278d9d0aedc19c58c0fb`. The original 0.6.0 archives were verified twice before the new offline installation. Keep [all three frozen invalid diagnostics](2.1C.md) in downstream tables.
- The methods reviewer approved testing [P1](../../eval/harness/MODELS.md) separately from the proposed six confirmatory slots. Use a local 7B model within memory limits and a separate revision for every open checkpoint. The confirmatory hosts, rates, precision and actual served revisions remain to be verified. Never substitute unpinned models or treat the local API charge as the total cost of compute.
- The reviewer identified a predictable discrepancy direction, unequal exposure to possible collisions, a USD cost comparison that mixed free and billed calls, and the risk of losing hypotheses when observations are missing. The study session crossed discrepancy side and sign, added the exposure offset and separated costs. `4848437` restricts inference to observed outcomes, keeps 17 mapping and measurement criteria separate from the 31 total, and preserves missing revision cells and the full 454-test family. Keep failed effects unavailable and halt for review after exporting the results. The paired sensitivity check indicates very low power for six task clusters.
- The combined Windows run passed build, lint, 651 Vitest cases, four probe tests, seven browser tests, four evidence theme checks, 25 evaluation tests and four audit negatives. The revised offline Docker rehearsal passed all five arms. Synthetic expert metadata, all 36 Playwright reader periods, R formula and resampling checks passed. The new synthetic R run reproduced the [contrast digest and 28 unavailable tests](3.1B.md). No remote CI, human studies, provider calls, paid runs or freeze.

### Solo measurements

Chrome 159.0.8154.113 reported Intel Arc 140V, ANGLE D3D11 and 120 Hz. The [same procedure](1.4A.md#hardware-timing) ran alone. Local data is under `out/m3/timing-RZPMlI/data.json`. Blank and all 12 interaction p99 values were 8.5 ms, a net difference of 0.0 ms at recorded precision. Cold desktop and phone times to idle were 497.4 and 579.8 ms on foundation and 504 and 530 ms on comparison. All full scroll p99 values were within 16.7 ms, with one at the limit. Preserve the earlier 60 Hz failure and the outstanding RTX 4070 repeat.

| Story                  | Desktop p99 ms | Phone p99 ms | Over 50 ms desktop / phone |
| ---------------------- | -------------: | -----------: | -------------------------: |
| Potomac                |            8.6 |          8.5 |                      1 / 0 |
| Potomac Night          |           16.7 |         16.6 |                      0 / 0 |
| Comparison             |            8.5 |          8.6 |                      1 / 0 |
| Chapter                |            8.5 |          8.5 |                      0 / 0 |
| Potomac Evidence       |            8.6 |         16.6 |                      0 / 1 |
| Potomac Night Evidence |           16.6 |          8.8 |                      2 / 1 |
| Evidence gallery       |            8.5 |          8.5 |                      0 / 0 |

## Wave 2.2

- Two independent agent reviews passed after the [corpus corrections](2.2A.md#independent-agent-reviews). Preserve the notices and the limits on each source. Only the original schematic carries CC0 for the Rhine model. Stage author data with the common brief. The task-local acquisition directory stays private.
- Keep the same permissions for reproducible data preparation in every arm. Explicitly distinguish estimated mover intervals from ranks, annual loss magnitudes from signed balances and section freight from gauge counts. The [audit](2.2A.md#freeze) supplies revised values for all 15 affected claims.
- Carry forward the owner's hardware exception. The [local 120 Hz measurements](#local-timing) apply to the same renderer and CLI. The audit changed corpus and test files only. Preserve the 60 Hz and 120 Hz records separately and keep the reference repeat open.

## Wave 2.1

### Integration

- Merged [2.1A](2.1A.md), [2.1B](2.1B.md) and [2.1C](2.1C.md) in order at `9790be2`, `0882b9e` and `d2ea0d3`. Stage 2 has 177 numeric reference claims and nine single-field counterfactuals. Each revision names one target claim. Recompute all affected quantities before evaluating drift. A changed estimate can reorder other ranks.
- The lead installed the five SHA-verified tarballs with npm offline in an isolated consumer. Export `eval/validator-bench`, `fixtures` and `examples/projects` from `3ce0053` into the consumer, then run `node eval/validator-bench/run.mjs --record` there. The Windows Chrome 159.0.8154.113 result matched the [committed observations](../../eval/validator-bench/observations.json) byte for byte. Keep the original exploratory labels (108/113), reviewed code detections (120/120) and conforming detections (118/120) together. Five additional codes reduced micro precision to 0.96. All 120 control checks were clear across 11 reused templates.
- The regression test failed on the original schema because `ids.observationLabel` is unknown. Local source fix `7676484` restricts IDs to the scene, layer, source and scale. Keep the five tested Stage 1 packages intact for Stage 3. The fix is unpublished. Never substitute the source run for the frozen observations.

- The local rerun with `node eval/validator-bench/run.mjs --record --strict-diagnostics` passed 120/120 by either measure. Observations SHA-256 `df13227a2c16e757f27eb9111e9e80c9ffd091bade39c85351ea65bbc7377f8f`. Precision remained 0.96. Windows build, lint, 650 Vitest tests, four probes, seven browser tests, four evidence themes and two scoring tests passed. The first sandboxed test run could not create a Windows junction. The unrestricted rerun passed. Generated worktrees had quadrupled Vitest discovery. Excluding ignored `out/` restores one run per test.

### Local timing

Windows reported Intel Arc 140V at 120 Hz on this run. Chrome 159.0.8154.113 reported the same rate and ANGLE D3D11. The [Stage 1 procedure](1.4A.md#hardware-timing) ran alone after regression testing. Reports are retained locally under `out/m3/timing-VlwXA7/data.json`. All 12 interaction workloads passed with 240 frames each. Blank, scroll, swipe and synced p99 were all 8.5 ms. Cold start to idle on desktop and phone took 513.1 and 563.2 ms for foundation and 513.6 and 497.3 ms for comparison. The RTX 4070 at 144 Hz remains outstanding.

| Full story             | Desktop p99 ms | Phone p99 ms | Intervals over 50 ms, desktop / phone |
| ---------------------- | -------------: | -----------: | ------------------------------------: |
| Potomac                |            8.6 |          8.5 |                                 0 / 0 |
| Potomac Night          |            8.5 |          8.6 |                                 1 / 0 |
| Comparison             |            8.5 |          8.5 |                                 1 / 0 |
| Chapter                |            8.5 |          8.5 |                                 0 / 0 |
| Potomac Evidence       |            8.5 |          8.5 |                                 0 / 0 |
| Potomac Night Evidence |            8.5 |          8.5 |                                 0 / 1 |
| Evidence gallery       |            8.5 |          8.5 |                                 0 / 0 |

### Design

- Start all three worktrees at `de1f478`. It records the successful CI run on `133eb11`. The five archives match the [Stage 1 checksums](release-0.6.0.sha256). Leave the release and timing exception unchanged.
- The original public-domain / CC0 wording conflicts with the requested sources. [WGMS](https://wgms.ch/data-exploration/) specifies CC BY 4.0 and requires original subset credits. [Eurostat statistics](https://ec.europa.eu/eurostat/help/copyright-notice) require acknowledgement and have exceptions. [GISCO statistical polygons](https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units) carry a separate commercial restriction. Prefer public-domain and CC0 inputs, allow documented open redistribution with attribution, exclude noncommercial or unclear grants and retain the license and source of every derivative. Keep third-party terms separate from the software license. This is a change to the plan, subject to the delegated audit.
- Stage only the task's intent, the common quality brief and the contents of its `data/` directory (as `raw/`) for authors across all arms. Preserve credits and measurement limitations. Keep oracle, trap, revision, preparation, test and audit files outside every author workspace. The held-out designation describes access during the experiment. Public descriptions of the domains already exist.
- Use the stricter count in the §4 blueprint, at least 100 seeded mutants in addition to controls. Score actual diagnostics against the seeded code and retain additional findings. Count a clean case with any finding as flagged. Keep the nine CI projects' [known warnings](#2026-12-23--stage-1) separate from clean controls. Include both story defects and environmental or publication faults in the inventory and identify the latter explicitly.

## Wave 1.4

- The product checkpoint uses two independent agent assessments as delegated. Each edition clears 88 after a revision. [Record the ratings](../m2-scoring.md#m3-review--wave-14) separately from external raters, consent and reader data.
- The two cancelled ARM runs never reached checkout. GitHub reported hosted runner capacity constraints. Use the [standard Intel macOS runner](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) with identical commands. Keep the existing Ubuntu image thresholds. The [two new phone references](1.4A.md#canonical-linux-references) reflect Ubuntu's installed fonts.
- Retain the exact [tested package bytes](1.4A.md#frozen-consumer-inputs) locally. No registry release or main-branch merge is needed for a benchmark.
- **Owner-approved hardware exception, 2026-12-23.** Carry the 144 Hz check forward and continue stages with local results clearly labeled. The [60 Hz control and story measurements](1.4A.md#hardware-timing) miss the threshold. The unavailable RTX 4070 repeat stays open. Keep the actual machine, display rate and blank control with each result. Make no reference performance claim until the specified repeat passes.

## Wave 1.2

- An independent GIS and statistics agent reviewed the integrated code. The team reproduced and fixed three errors. Trend now uses elapsed days between valid measurements and retains missing periods as nulls. Normalized pairs must share their multiplier and operands. Text surrounding a binding cannot supply a different sign, digits or conflicting recognized unit. The review also caught missing normalization references, impossible dates, shifted long-series stations and leading decimal literals. See `d48dc54` and `05c77b5`. The exact slope calculation has a 2,048-observation guard. A larger input receives a budget diagnostic.
- Grouped aggregates expose both an overall result and group details. The default scalar binding refers to the overall result. Use a filter for a claim about a single group. Keep original units in the lock and display units in the published trace.
- The first integration exposed a change in which feature a failed V4 pairing identified. The check now visits the offending source's keys first and still joins strictly by ID. Build and lint passed. The combined run passed 622 Vitest cases, four probe tests and seven browser tests. A simultaneous rebuild removed the assets during the separate evidence smoke, which passed on all four themes when rerun after the build. After review, 205 core tests and 13 publication, compatibility and station tests passed.
- The pinned Noble container matched 229/244 images. Its 15 phone particle-legend differences match the [V3 discrepancy](../m2-v3/stage-4.md#remote-ci). All 244 passed on the [canonical Ubuntu runners](https://github.com/GeoScenarioScripter/map-bard/actions/runs/51363089584). Core measured 421,226 bytes gzip. The evidence script measured 4,517 bytes and the stylesheet 1,180 at gzip level 9. The Windows job saw a meshopt frame mismatch. Keep thresholds and references intact and check the release candidate on all platforms.

## 2026-12-23 · Stage 1

- Use the [execution plan](../experiment-readiness.md) and branch from `c808c07`. The owner delegated technical decisions and requested expert agent review. Record those assessments as agent reviews. Human participant results, external rater reliability and ethics approval require their own evidence.
- The owner authorized the Stage 1 feature push, draft PR, and release version changes. Freeze local tarballs after testing. npm publication is separate from the experiment.
- Count codes directly in [DiagnosticSchema](../../packages/schema/src/diagnostics.ts). The baseline has 32. Adding all 12 named codes gives 44. Stage 2 coverage must track the actual enum.
- Compare the complete diagnostic baseline. On a Linux build of `c808c07`, loading, compiling and critiquing the nine CI projects gave five `TEXT_OVERFLOW_LIKELY` warnings. Both Potomac themes have one on `inspect-gauges`. The comparison gallery has one each on `swipe` and `synced`. The chapter gallery has one on `chart`. The other five projects have none. Keep those checks enabled. The baseline core gzip size is 421,227 bytes (411.4 KiB).
- Run Linux goldens in the pinned Playwright 1.64.1 Noble container with networking disabled and dependencies from the pnpm cache. Keep the golden thresholds unchanged. Record refresh rate, GPU and blank control for local probes. The available Windows display reports 60 Hz Intel Arc 140V. There are no repository self-hosted GitHub runners. Do not infer 144 Hz performance from this machine or reuse M2 results.
