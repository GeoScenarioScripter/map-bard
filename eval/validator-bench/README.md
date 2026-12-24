# Diagnostic validation and Table 3

Build the workspace first. Run from its root with Node 20.6+ and a local Chromium available to the CLI. Set `MAPBARD_CHROME_PATH` if necessary. All captures are offline.

```sh
pnpm -r build
node --test eval/validator-bench/score.test.mjs
node eval/validator-bench/run.mjs --record
node eval/validator-bench/run.mjs --record --strict-diagnostics
```

The third command asserts coverage of the 44-code public enum, at least 100 seeds, no findings on controls and recall of 1 by expected code. Every run reports malformed diagnostics and scores schema-valid detections separately. The fourth command also requires every finding to parse. It fails on the frozen 0.6.0 release. See the [handoff](../../docs/m3-eval/2.1C.md) before citing results. `--record` writes only to ignored `eval/validator-bench/out/` and emits `observations.json`, `table-3.md` and `schema-valid.md`. The [committed run](observations.json) remains frozen. The table covers diagnostics. Frame timings and bundle measurements have separate [hardware and build conditions](../../docs/m3-eval/1.4A.md).

## Sampling and interpretation

- [The control generator](projects.mjs) derives ten static templates from the repository's synthetic two-period, V3, V4 and gallery fixtures. The derived examples include synthetic interval and 15-period observations with two gaps, the measured ACS estimates and a Census density recomputed from population and land area. All fabricated test data are software fixtures. No held-out benchmark task, model answer or study observation enters this suite.
- [The mutation catalog](specimens.mjs) edits one factor at a time. It materializes each static pair in fresh temporary projects, refreshing derived locks unless the mutation itself tests staleness. A public load, compile and critique pipeline collects warnings and errors, including those returned by lock refresh. Some seeds intentionally fail before compilation. The runner checks unique IDs and input fingerprints for edits prior to lock generation. Post-lock mutations have separate named recipes. The two legacy negative zoom boundary probes remain executable alongside the 113 scored static seeds.
- [The visual suite](visual.mjs) adds seven checks using one explicitly offline ACS publication. A clean browser run supplies the common control. The runner breaks phone and desktop popover containment, covers the phone view with its scene card, hides chips, requests a nonexistent browser, replaces one captured phone screenshot with the wrong state and removes one reference. The last two exercise the real comparison function against same-run copies at the normal minimum tolerance. This isolates image comparison from machine variation. Browser and golden faults test infrastructure. None of the visual mutations edit checked-in references or production code.
- Each of the 120 pairs has one expected code. The controls are reused, so 120 is a mutation count. There are eleven underlying control projects including the offline variant. The nine unmodified CI stories are separately inventoried. The controls and mutants are designed regression cases with dependent observations, unsuitable for estimating field prevalence or scientific generalization.
- [Scoring](score.mjs) counts each distinct emitted code at most once per specimen. One exact match contributes one true positive. A missing expected code contributes one false negative. Any other code contributes a false positive even if a sensible consequence of the seed. A warning counts the same as an error. Clean FPR counts pairs with at least one finding on their clean side divided by all scored pairs. Micro precision, recall and F1 use pooled counts. Undefined rates display as dashes. Schema-valid metrics apply the same calculations after rejecting malformed diagnostic objects. Both kinds of results and the original exploratory labels are retained.
