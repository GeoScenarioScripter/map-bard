# Diagnostic validation and Table 3

The [0.6.2 results](0.6.2/observations.json) and [run record](../../docs/m3-eval/3.11A-validator.md) cover Wave 3.11. Preserve the [0.6.0 report](observations.json) and [its interpretation](../../docs/m3-eval/2.1C.md) for historical comparisons.

## Reproduce

Build the workspace first. Use Node 20.6+ with local Chromium available to the CLI. Set `MAPBARD_CHROME_PATH` if necessary. All captures are offline.

```sh
pnpm -r build
node --test eval/validator-bench/score.test.mjs
node eval/validator-bench/run.mjs --record --strict-diagnostics
```

For a frozen run, install the [five verified archives](../../docs/m3-eval/release-0.6.2.sha256) together in an isolated consumer. Copy `eval/validator-bench`, `fixtures` and `examples/projects` into a subdirectory of the consumer with the same relative paths. Run the last command there. Keep workspace links and `node_modules` out of the copy.

`--record` writes to ignored `eval/validator-bench/out/`. The primary table is `table-3.md`, the schema-conforming subset is `schema-valid.md`, and `combined.md` includes the five historical interactions. The portable JSON records the runtime, control format, compact findings and malformed payload details. The runner checks the full diagnostics before omitting messages and remedies from the compact rows. Treat only a successful strict run as release evidence.

## What is measured

- [Controls](projects.mjs) use the repository's synthetic fixtures and the ACS, Census and NOAA galleries. Each static pair uses fresh temporary projects. The runner refreshes locks before testing edits to derived state. Controls use authored format 0.3.0 except for the original two-period cases and the two archived 0.2.0 panel interactions. The reported version identifies the control even when an edit replaces a version field.
- [Mutations](specimens.mjs) exercise public load, lock, compilation and critique APIs. A local image also exercises the renderer's copy-time hash and destination checks. A normal edit to locked source bytes tests input staleness. The runner checks specimen IDs, fingerprints edits before lock generation and uses distinct recipes for later mutations.
- [Metadata cases](metadata.mjs) pair each licensed or otherwise supported number with a changed title. Checks require a clean control and the expected warning or error on that exact field. Examples include altered hemispheres, identifiers, precision, year ranges, attribution, rates, confidence, counts, age thresholds, filter operators, grid widths and trail duration. A number in a URL cannot support a citation.
- [Browser cases](visual.mjs) share one clean offline ACS control. They break phone and desktop popover containment, cover the phone with its scene card, hide evidence chips, block Escape, supply a missing executable or directory, replace one captured screenshot with another state and remove a reference. Screenshot comparisons use same-run copies at normal minimum tolerance. Browser and reference faults test infrastructure. No checked-in golden changes.
- [Scoring](score.mjs) gives one vote per distinct code on each side of a pair. A missing expected code adds a false negative. Every extra code adds a false positive. Clean FPR is the proportion of paired controls with any finding. Severity does not weight the vote. Micro precision, recall and F1 use pooled counts. Undefined rates display as dashes.

The strict gate requires every finding to conform to the diagnostic schema, all 44 codes detected at least twice on 0.3.0 controls, at least 120 scored detections on those controls, full recall and no extra codes on the primary specimens. All five coupled cases are replayed and scored separately, with their historical extra codes asserted. Report the pooled result alongside primary precision. Two negative-zoom probes remain unscored. Nine CI stories are inventoried separately.

These are designed regression cases with reused controls. They do not estimate field prevalence or performance on unseen tasks. No pilot answer, held-out task or reader observation enters the suite. Frame timing and bundle measurements have [separate procedures](../../docs/m3-eval/1.4A.md).
