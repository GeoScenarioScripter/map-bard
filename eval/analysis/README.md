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

| Field                                 | Meaning                                                                                                                                                                                                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| phase, task, model, condition, repeat | `pilot` requires one slot P1–P6, repeat 1, all five conditions and T1/T4/T5/T7/T8. `calibration` takes nine distinct practice cells, separate from the main runs. `confirmatory` requires T1–T9 × M1–M6 × four primary arms × three repeats. C2.5 is excluded from this panel. |
| built, coverage                       | Boolean publication success and adjudicated proportion of required reference claims observed (including contradictions), in [0,1]. Keep failed builds at zero.                                                                                                                 |
| desktop, phone                        | Ordered arrays of local PNG paths. Use at least two distinct frames per successful view and identical sampling rules across arms. Keep actual failures, including blank output. Use a common empty frame for missing output and document it privately.                         |
| reviewed                              | Object with desktop and phone arrays of SHA-256 strings in the same order. After inspecting each frame, compute `sha256(pixels(readFileSync(path)))` using the helpers in `reader-study/pages.mjs` and `rubric/blind-pack.mjs`.                                                |

The middle row after sorting by coverage then repeat is selected within each cell. No rerolls. If all three scores tie, repeat 2 is used. Inspect the rasters for tool, author, condition or model names before certifying them. Mask incidental run labels with the same fixed overlay for all arms if needed and retain the originals separately. Keep attribution, evidence, units and meaningful design differences intact. Unresolvable labels fail neutrality. The generator isolates rendered frames, strips ancillary PNG metadata and uses UUIDs for images and specimen IDs. This removes source, CSS tokens, URLs and author filenames from the review interface. All nine credits travel together in one identical notice, including the mandatory turbine creator credit. Reviewers may still recognize style. They can judge visual continuity across ordered frames but cannot infer interaction latency, keyboard operation or animation smoothness.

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

Short stories may show the closing credit even in the selected pair. The sampler checks the selected captures’ visible DOM text in `outcome.json` for MapBard or C1–C4, P1–P6 and M1–M6 identifiers. A match or absent text audit blocks the pack without taking a different sample. Inspect the pixels independently for logos, text drawn on the map and other visible cues.

### Ratings

Give expert raters only `out/panel/review/`. The seven dimensions follow the 15/20/15/15/15/10/10 baseline. Zero denotes no usable evidence or a misleading result. Use the midpoint for usable results with substantial defects. Randomly shuffled specimens share one locked order within a pack. All ratings are recorded before any production questions appear. The follow-up shows the sampled sequences again and requires a guess, with an explicit unsure option. Largest remainders round 10% stratified by condition to 22 of 216 (three of 25 in pilot). For each actual group and rater, Bang’s index is the mean of +1 correct, −1 incorrect and 0 unsure over prompted cases only. Groups are imperative and declarative. This binary check does not measure recognition of individual declarative conditions or model IDs.

Score the nine practice specimens first. Run `Rscript eval/analysis/calibration.R calibration.csv` before issuing the main pack. Require ≥3 independent external raters, a complete crossed panel, absolute-agreement ICC(2,k) ≥.75 and interval Krippendorff alpha ≥.70 for total scores. The main panel repeats the reliability check. Study pseudonyms are generated per session. Preserve eligibility and duplicate checks in a separate protected enrollment record. Reloading resets progress. Keep the page open until the final JSON download is verified.

## Reader study

```sh
node eval/reader-study/build.mjs out/readers out/m3/release-0.6.0
node eval/analysis/score.mjs reader out/readers/private.json response1.json response2.json > reader.csv
node --test eval/reader-study/studies.test.mjs
```

Default generation is synthetic. The optional final argument `confirmatory` is reserved for authorized human studies after ethics approval and a documented consent, withdrawal, accessibility and debriefing process. The page neither solicits consent nor infers it from completion. Identify planted discrepancies and correct every false statement using the source records during debriefing. Do not collect direct identifiers. Keep raw data under the approved retention and access policy.

Randomize assignments in blocks of twelve, one folder per sequence and discrepancy variant within each block. Give each reader only the assigned UUID folder. The six sequences consist of a cyclic Latin square and its reversal with a second, orthogonal square for task order. Each participant sees each of T1, T2 and T8 and each presentation once. Every task × presentation occurs four times per block. Changing the discrepancy direction independently of its position prevents a larger-number shortcut. Balance the order of paired statements and the position of the planted discrepancy across sequences. Record incomplete participation and withdrawals outside these files, and report them separately from complete panels.

Readers see identical short reports and full credits. R2 adds uncertainty or scope, R3 adds the archived interactive popover. This isolates reading from navigation. The trace is an instrument-specific adaptation of the verified observations to the frozen evidence reader interface. It uses file hashes, identity, values, units, formula, limitations and available MOE. It does not test a compiler invocation or a full map scene. Only the discrepancy question includes an intentionally altered value. Verification is exact reproduction of the positive amount at displayed precision, with the report available. This measures lookup accuracy. Discrepancy detection is a forced choice with chance level 50%. ECI is confidence on the supported statement minus confidence on the unsupported statement, each 0–100. Analyze unsupported confidence separately to check automation bias.

## Analysis inputs and execution

The R tools run separately from shipped software. Tested offline with R 4.3.3, glmmTMB 1.1.8, lme4 1.1-35.1, ordinal 2023.12-4 and jsonlite 1.8.8 in the lead’s local Ubuntu image. No packages added to MapBard. The analysis writes session information for reproducibility.

```sh
Rscript eval/analysis/check.R
Rscript eval/analysis/analyze.R --synthetic out/stats
Rscript eval/analysis/analyze.R /private/complete-inputs /private/candidate-output
```

Only the third command consumes real observations. Use it only after protocol freeze, dataset checks and human study gates. Archive the exact Git revision and runtime image digest. A nonzero exit leaves diagnostic artifacts. Do not publish them as completed analyses. Synthetic mode prefixes every chart and data file, skips full resampling and exercises table generation against the actual historical validator report. Hardware is never simulated.

CSV files are UTF-8 with headers. Input phases are `confirmatory` except for `calibration.csv`. Ensure private review keys, measured hardware records and the analysis roster match audited run identities. Keep pilot responses separate.

- `runs.csv` has 702 unique rows with protocol, phase, task, model, condition, repeatId, build (0/1), tokens, usd, her, herN, eor, eorN, traps, trapsN, qrs, qrsN, states, occlusions, unbound, contradicted and repairs. Protocol is `eval-protocol-v1`. Each N is the adjudicated eligible denominator. The numerator counts errors for HER and EOR, avoided mapping and measurement traps and retained qualifications for the other rates. Resolve ambiguous items before export. Missing rate opportunities are 0/0 and excluded per endpoint. Unavailable counts are NA, never invented zeros. Build failures stay in the build analysis. Fit sizes appear with the contrasts. Disclose missing opportunities and differential survivorship.
- `repairs.csv` carries phase and the four run identifiers with code, first and last counts for each diagnostic. `drift.csv` carries the same identifiers with blocked and fresh (0/1), on M1 repeat 1 across 36 primary arm × task pairs. Distinguish rejection of stale claims from successful refresh. Use NA and a nonblank reason for unavailable outcomes. Keep those cells grey in Figure 7.
- `expert.csv`, `calibration.csv` and `reader.csv` are exports of the private scorer. Keep full crossed panels and at least five complete blocks of twelve readers. The scorer rejects repeated pseudonyms within a response set.
- `hardware.csv` contains device, hz, blank, p99 and coreGzip plus project and workload identifiers. Keep blank and raw p99 in milliseconds and gzip size in bytes. Use simple text fields safe for LaTeX. The script adds net overhead. No hardware verdict is inferred.

Figures 3–8 are vector PDFs. Tables 3–4 are CSV and LaTeX, including separate reviewed, original static and strict payload metrics, plus a separate list of malformed diagnostic IDs. Figure 3 includes the M1/M2-only sub-ablation as a descriptive series. Compare C2.5 only to matching M1/M2 arms. The cost frontier uses the mean expert score and mean observed cost of the selected specimens by tier and condition. The USD axis, quality estimate and ratio use billed specimens only. The token axis includes all selected specimens. Each CSV identifies included series. These are empirical frontiers without uncertainty-based dominance claims.

## Inference and limits

The primary analysis uses T4–T9 with separate all-task sensitivity fits. T4, T5, T7 and T8 have pilot exposure by design. They cannot be described as entirely unseen. Do not tune outcomes on these tasks. Paired tiers compare flagship minus efficient. A negative difference in that gap for C4 versus C1 or C2 is narrowing. The mirrored contrast compares Efficient C4 directly to Flagship C1. Rates use beta-binomial logits, build, drift and reader accuracy use logistic models, and counts use negative binomial type 2. Occlusion models offset by log(states) and require positive exposure. Series is sum-coded and fixed where identifiable. The matched sub-ablation has only one series. The revision set varies only by condition and task. Random intercepts cover tasks, crossed specimens and raters for expert scores, and participants for reader scores. The reader model controls period and sequence. Interpret its three task levels cautiously.

Gaussian mixed models estimate point differences on scores, ECI and unsupported confidence. Standardized descriptive differences divide the contrast by overall endpoint SD with a small-sample correction based on cluster count. Ordinal sensitivity models use five equal-width categories as fractions of each rubric maximum. Exponentiated effects give odds ratios or count rate ratios on the link scale. Model R² uses fixed linear predictor variance, random intercept variance and observation variance on the latent scale by delta approximation. Two-sided model Wald p-values use one conservative Holm family over all 454 planned rows including unestimable contrasts. Confirmatory percentile intervals use 999 refits resampling whole tasks or whole readers. Withhold inference on convergence failures, unidentifiable comparisons or fewer than 95% successful bootstrap fits. Treat separated outcomes such as universal stale blocking as descriptive when inference is unidentifiable. Failed contrasts are inconclusive, with p-values suppressed and their multiplicity slots retained. Other endpoints remain in the output. Do not try alternate models silently.

The synthetic power check simulates paired normal differences at 6 and 60 independent clusters, 5,000 draws per scenario, with two-sided .05/6 and .05/454 thresholds. It is a sensitivity screen only. It does not estimate full-model power under the broader Holm family, clustering, attrition or separation. Six held-out tasks are especially limiting. A null result cannot establish equivalence or absence of harm.
