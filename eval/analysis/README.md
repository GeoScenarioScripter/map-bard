# Experimental instruments and analysis

Run from the repository root with Node 20+, the frozen archives and tar on PATH. Output directories must be new. Keep all response files, mappings, reviewer attestations and drafts outside version control. Keep each set of generated materials together with its credits, checksums and private key. Replace a key only by regenerating its study. Never distribute private keys to reviewers or readers.

## Expert panels

```sh
node eval/rubric/neutrality.mjs --synthetic out/metadata
node eval/rubric/blind-pack.mjs runs.json out/inspection pilot --inspect
node eval/rubric/blind-pack.mjs --cues out/inspection/private.json responses.json
node eval/rubric/blind-pack.mjs runs.json out/panel pilot out/inspection/private.json responses.json
node eval/rubric/neutrality.mjs --audit out/panel
node eval/analysis/score.mjs expert out/panel/private.json one.json two.json three.json > expert.csv
```

The synthetic check uses identical featureless rasters. It provides no evidence about recognizable visual styles or actual pilot runs. For a real pack, supply a JSON array of reviewed runs. Each row has these fields.

| Field                                 | Meaning                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| phase, task, model, condition, repeat | `pilot` requires one slot P1–P7, repeat 1, all five conditions and T1/T4/T5/T7/T8. `calibration` takes 18 distinct T1–T3 practice cells, separate from the main runs. `confirmatory` requires T1–T31 × M1–M10 × four primary arms × three repeats. C2.5 is excluded from this panel.                                                                          |
| built, coverage                       | Boolean publication success and adjudicated proportion of required reference claims observed (including contradictions), in [0,1]. Keep failed builds at zero.                                                                                                                                                                                                |
| desktop, phone                        | Ordered arrays of local PNG paths. Use at least five distinct reviewed scroll frames per successful calibration or confirmatory viewport (two frames per successful historical pilot viewport) and identical sampling rules across arms. Keep actual failures, including blank output. Use a common empty frame for missing output and document it privately. |
| reviewed                              | Object with desktop and phone arrays of SHA-256 strings in the same order. After inspecting each frame, compute `sha256(pixels(readFileSync(path)))` using the helpers in `reader-study/pages.mjs` and `rubric/blind-pack.mjs`.                                                                                                                               |

The middle row after sorting by coverage then repeat is selected within each cell. No rerolls. If all three scores tie, repeat 2 is used. Inspect the rasters for tool, author, condition or model names before certifying them. Mask incidental run labels with the same fixed overlay for all arms if needed and retain the originals separately. Keep attribution, evidence, units and meaningful design differences intact. Unresolvable labels fail neutrality. The generator isolates rendered frames, strips ancillary PNG metadata and uses UUIDs for images and specimen IDs. This removes source, CSS tokens, URLs and author filenames from the review interface. All task credits travel together in one identical notice, including the mandatory turbine creator credit. Reviewers may still recognize style. They can judge visual continuity across ordered frames but cannot infer interaction latency, keyboard operation or animation smoothness.

Give an independent inspector only `out/inspection/review/`. They classify each frame and save `responses.json`. The private check maps responses to the inspected hashes. Explicit tool cues, absent reviews, blank or repeated frames for successful runs, and a layout unique to one production family across multiple tasks at a given width stop scoring. Preserve failed outputs and review any cue before revising the protocol. A clean screen cannot establish human blinding. Metadata rehearsal keys are ineligible for ratings.

### Frame inspection

For each anonymous PNG filename, save one v3 record with three independent choices and an optional note.

| Field         | Values and instructions                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `layout`      | Choose `article`, `sidebar` (including split panels), `overlay` (including a card, caption or sheet over a map), `map` (map only), `other` or `blank`. |
| `explicitCue` | Choose `branding` only when a name, logo or watermark identifies a tool, library, platform, author, model or condition. Otherwise choose `none`.       |
| `chrome`      | Choose `scale-single`, `scale-dual`, `nav-controls`, `other` or `none` using the priority below.                                                       |
| `note`        | Optionally describe the visible detail in a string.                                                                                                    |

If a distance scale is visible, choose `scale-single` for one unit system or `scale-dual` for both metric and imperial. Otherwise choose `nav-controls` for zoom buttons, a compass or a north arrow, `other` for another unbranded widget such as a slider, or `none`. Note any additional controls. Only the selected category enters the automated counts.

`--cues` prints a private JSON report even when the screen fails. Keep it with the key. Counts in `layouts` and `chrome` are grouped by viewport and production family (C1 imperative, remaining arms declarative). `failures` lists blocking findings. `warnings` flags a layout shared by both families when it appears in at least 75% of coded frames for one family and at most 25% for the other at that width. It also flags a widget category confined to one family across two or more tasks at a width. Warnings alone do not block scoring.

Archived v1 layout strings supply no chrome data. A v1 `cue` still blocks scoring and counts as `unclassified` because that response replaced the layout. Archived v2 `other` answers keep their original category. The checker cannot infer distance units from them.

For the development rehearsal, use a new private directory outside Git.

```sh
node eval/rubric/blind-pack.mjs manifest.json inspection rehearsal --inspect
node eval/rubric/neutrality.mjs --audit inspection
node eval/rubric/blind-pack.mjs --cues inspection/private.json responses.json
```

Use `phase` = `rehearsal`, `model` = `development`, and `repeat` = 1 (beside) or 2 (over). Include at least two tasks from T1–T3 and both production families. Both placements are retained. Only the three development notices accompany this pack. It has no production guesses and cannot be used to generate a ratings panel.

The replacement audit's `sequence()` samples each width separately. It considers positive `file:` scroll positions, excluding interaction probes. Among ordered pairs with different stripped PNG hashes it chooses the pair nearest one-third and two-thirds of the maximum observed scroll position by summed absolute distance. If no such pair exists, it uses the opening and first scroll capture if distinct. Otherwise it returns the first scroll capture (or the opening on a single screen) and a missing second frame. The audit records placeholders for missing captures. A built story with a missing frame fails the screen.

Short stories may show the closing credit even in the selected pair. The sampler checks the selected captures’ visible DOM text in `outcome.json` for MapBard or C1–C4, P1–P7 and M1–M10 identifiers. A match or absent text audit blocks the pack without taking a different sample. Inspect the pixels independently for logos, text drawn on the map and other visible cues.

### Ratings

Give expert raters only `out/panel/review/`. The seven dimensions follow the 15/20/15/15/15/10/10 baseline. Zero denotes no usable evidence or a misleading result. Use the midpoint for usable results with substantial defects. Each rater receives a separately shuffled order. All ratings are recorded before any production questions appear. The follow-up shows the sampled sequences again and requires a guess, with an explicit unsure option. Largest remainders round 10% stratified by condition to 124 of 1,240 (three of 25 in pilot). For each actual group and rater, Bang’s index is the mean of +1 correct, −1 incorrect and 0 unsure over prompted cases only. Groups are imperative and declarative. This binary check does not measure recognition of individual declarative conditions or model IDs.

Score the 18 practice specimens first. Run `Rscript eval/analysis/calibration.R calibration.csv` before issuing the main pack. Require ≥3 independent external raters, a complete crossed panel, absolute-agreement ICC(2,k) ≥.75 and interval Krippendorff alpha ≥.70 for total scores. The main panel repeats the reliability check. Study pseudonyms are generated per session. Preserve eligibility and duplicate checks in a separate protected enrollment record. Keep the page open until the final JSON download is verified.

## Reader study

```sh
node eval/reader-study/build.mjs out/readers out/m3/release-0.6.2
node eval/analysis/score.mjs reader out/readers/private.json response1.json response2.json > reader.csv
node --test eval/reader-study/studies.test.mjs
```

Default generation is synthetic. The optional final argument `confirmatory` is reserved for authorized human studies after ethics approval and a documented consent, withdrawal, accessibility and debriefing process. The page neither solicits consent nor infers it from completion. Identify planted discrepancies and correct every false statement using the source records during debriefing. Do not collect direct identifiers. Keep raw data under the approved retention and access policy.

Use two or more complete randomized blocks of 36 assignments, one UUID folder per sequence and discrepancy variant per block. Each of the 18 sequences combines one of six condition permutations and one of three task rotations. Each reader reviews T1, T2 and T8 once each. Every task × condition × period combination occurs four times per block. Record withdrawals and incomplete sessions outside the instrument.

The generator uses the local offline npm cache and headless Chromium to build scenes with the frozen CLI. R1, R2 and R3 share a locator image, source observations and full credits. R2 adds visible qualifications. R3 requires opening the archived evidence popover. The discrepancy changes the draft amount only. Verification asks for the source-correct amount, detection asks whether the draft agrees with the source, and ECI is confidence in the supported statement minus confidence in the unsupported one. See the [reader protocol and ethics review draft](../../docs/m3-eval/3.11C-reader.md).

## Analysis inputs and execution

The R tools run separately from shipped software. Tested offline with R 4.3.3, glmmTMB 1.1.8, lme4 1.1-35.1, ordinal 2023.12-4 and jsonlite 1.8.8 in the lead’s local Ubuntu image. No packages added to MapBard. The analysis writes session information for reproducibility.

```sh
Rscript eval/analysis/check.R
Rscript eval/analysis/check.R --eor-stress
Rscript eval/analysis/sensitivity.R
Rscript eval/analysis/analyze.R --synthetic out/stats
Rscript eval/analysis/analyze.R /private/complete-inputs /private/candidate-output
```

Only the final command consumes real observations. Use it only after protocol freeze, dataset checks and human study gates. Archive the exact Git revision and runtime image digest. A nonzero exit leaves diagnostic artifacts. Do not publish them as completed analyses. Synthetic mode prefixes every chart and data file, skips full resampling and exercises table generation against the 0.6.2 validator report. Hardware is never simulated.

The optional EOR check includes the lightweight checks and reruns the synthetic unseen-task fit with 50 whole-task resamples and 46,656 wild weights. The sensitivity script prints a planning grid for independent paired-normal task differences, using the first Holm threshold for families of three and four tests. It estimates neither mixed-model power nor the effect of MapBard.

To reproduce the [31-task rehearsal](../../docs/m3-eval/3.11C-analysis.md#31-task-rehearsal) with the same local image, run the following from the repository root in a POSIX shell. Use a fresh output directory.

```sh
mkdir -p out
mkdir out/stats-31 &&
docker run --rm --pull=never --network none \
  -v "$PWD/eval:/work/eval:ro" -v "$PWD/out/stats-31:/results" -w /work \
  sha256:aa606d04b89dfacdd59f42b60337832416c4be34f379eb348046e47311a805e9 \
  sh -ec 'Rscript eval/analysis/sensitivity.R > /results/SYNTHETIC-sensitivity.csv
          Rscript eval/analysis/check.R --eor-stress
          Rscript eval/analysis/analyze.R --synthetic /results/analysis'
```

Inspect `SYNTHETIC-fit-diagnostics.csv` for withheld fits and `SYNTHETIC-primary-holm.csv` for missing primary tests even after a successful exit. Synthetic mode reports calibration and full-panel agreement without enforcing the real-study thresholds.

CSV files are UTF-8 with headers. Input phases are `confirmatory` except for `calibration.csv`. Ensure private review keys, measured hardware records and the analysis roster match audited run identities. Keep pilot responses separate.

- `runs.csv` has 3,906 unique rows with protocol, phase, task, model, condition, repeatId, build (0/1), tokens, usd, her, herN, eor, eorN, traps, trapsN, qrs, qrsN, coverage (the observed fraction of required oracle claims), states, occlusions, desktopStates, desktopOcclusions, phoneStates, phoneOcclusions, unbound, contradicted and repairs. Protocol is `eval-protocol-v1`. Each N is the adjudicated eligible denominator. The numerator counts errors for HER and EOR, avoided mapping and measurement traps and retained qualifications for the other rates. Resolve ambiguous items before export. Missing rate opportunities are 0/0 and excluded per endpoint. Unavailable counts are NA, never invented zeros. Build failures stay in the build analysis. Fit sizes appear with the contrasts. Disclose missing opportunities and differential survivorship.
- `repairs.csv` carries phase and the four run identifiers with code, first and last counts for each diagnostic. `drift.csv` carries the same identifiers with blocked and fresh (0/1), for repeat 1 across all 1,302 model × condition × task cells including C2.5 for M1/M2. Distinguish rejection of stale claims from successful refresh. Use NA and a nonblank reason for unavailable outcomes. Keep those cells grey in Figure 7.
- `expert.csv`, `calibration.csv` and `reader.csv` are exports of the private scorer. Keep full crossed panels and at least two complete blocks of 36 readers. The scorer rejects repeated pseudonyms within a response set.
- `hardware.csv` contains device, hz, blank, p99 and coreGzip plus project and workload identifiers. Keep blank and raw p99 in milliseconds and gzip size in bytes. Use simple text fields safe for LaTeX. The script adds net overhead. No hardware verdict is inferred.

Figures 3–8 are vector PDFs. Tables 3–4 are CSV and LaTeX, including separate reviewed, original static and strict payload metrics, plus a separate list of malformed diagnostic IDs. Figure 3 displays the four primary arms. Compare C2.5 only to matching M1/M2 arms. The cost frontier uses the mean expert score and mean observed cost of the selected specimens by tier and condition. The USD axis, quality estimate and ratio use billed specimens only. The token axis includes all selected specimens. Each CSV identifies included series. These are empirical frontiers without uncertainty-based dominance claims.

## Inference and limits

Read the [Wave 3.11C plan](../../docs/m3-eval/3.11C-analysis.md) for the locked family definitions, estimands, cluster tests, limits and checks. The 24 unseen tasks (`T6, T9, T10–T31`) form the primary automated and expert population. All-task and ordinal sensitivity fits report direction concordance separately. Reader outcomes use the 18-sequence design. Report all failed fits, missing exposures and uncertainty alongside estimates.
