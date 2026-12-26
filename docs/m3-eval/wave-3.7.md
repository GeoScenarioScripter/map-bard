# Wave 3.7 · Layout parity, cue-screen hardening and zero-quota development rehearsal

Planned 2026-12-25 in response to the [preliminary AI inspection](3.6A.md#preliminary-ai-inspection--2026-12-25).
**Stage 3 remains open.** This wave spends zero pilot quota, leaves all held-out tasks (`T4`–`T9`) untouched and preserves the frozen `0.6.0` tarballs, corpus manifest and P6 records.

## Exposed issues

All three blind AI inspections (`Atlas`, `Folio`, `Touch`) agreed on 97 of 100 frames and failed [blind-pack.mjs](../../eval/rubric/blind-pack.mjs) `--cues`. Nobody reported an explicit tool, author, model or condition label, but four defects surfaced.

| Defect in `3.6A.md`                                                                                                                                                                                                                   | Root cause in the codebase                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Phone layout exclusivity.** All three marked floating card (`overlay`) on 37/40 declarative frames and 0/10 C1 frames (all 5 tasks).                                                                                                | Every MapBard template collapses to `PHONE_SHEET` in [layouts.ts](../../packages/knowledge/src/layouts.ts) and an inset rounded card in [style.css](../../packages/renderer/runtime/style.css), while C1 receives no spatial or phone brief and builds vertical articles.                        |
| **Desktop layout exclusivity.** All three marked `sidebar` on 37/40 declarative frames vs 0/10 (Atlas/Folio) or 1/10 (Touch) for C1.                                                                                                  | [manifest.md](../../eval/harness/reference/manifest.md) lists `layout` values without describing spatial placement (so declarative authors default to `sidecar`), and [browser.md](../../eval/harness/reference/browser.md) gives C1 no persistent-map story layout options.                     |
| **Unbranded chrome conflated with explicit cues (Frames 97–99, T5 C1).** Atlas and Folio flagged stacked zoom/compass buttons as `cue`, halting `--cues` before layout evaluation; Touch coded layouts with zero cues.                | [blind-pack.mjs](../../eval/rubric/blind-pack.mjs) uses one single-select dropdown where `cue` overwrites the layout code and does not distinguish explicit branding from generic unbranded widgets; meanwhile [compiled.ts](../../packages/renderer/src/compiled.ts) omits `NavigationControl`. |
| **Unscreened uneven-but-shared layouts and latent footer leak.** Shared-but-skewed layouts can still reveal a condition, and [compiled.ts](../../packages/renderer/src/compiled.ts) emits `<p>Made with MapBard.</p>` in `.mb-outro`. | `checkCues` halts on the first error without reporting a full family × layout contingency summary, and [audit-pack.mjs](../../eval/results/replacement/audit-pack.mjs) has no automated DOM-text leak check on frames selected by `sequence()`.                                                  |

## Guardrails

- **Zero pilot quota and zero held-out exposure.** Rehearse only on development tasks `T1`–`T3`. Never stage, inspect or tune on `T4`–`T9` (especially unexposed `T6` and `T9`).
- **Keep frozen artifacts and P6 replay intact.** Do not modify [release-0.6.0.sha256](release-0.6.0.sha256), `eval/benchmarks/MANIFEST.sha256` (125 files), archived `P1`–`P6` records or P6's pinned `referencesDigest` (`653684ae...`) in [references.mjs](../../eval/harness/references.mjs).
- **Do not churn the 260 Linux goldens preemptively.** Test whether the shared spatial layout brief and reference parity clear the cue screen first. Only open a renderer phone-layout change if the development rehearsal shows MapBard's phone silhouette remains a standalone cue.

## Shared contracts

Freeze these three contracts before branching the parallel worktrees.

1. **Common spatial layout vocabulary (identical for `C1`–`C4`):**
   - **Desktop (`1440 × 900`):** persistent interactive map with prose placed by author choice either **(a) beside the map** (side column or split panel) or **(b) over the map** (floating card or bottom caption).
   - **Phone (`390 × 844`):** persistent map simultaneously visible alongside a compact bottom prose card or sheet (~35–45% viewport height), keeping legends, units, inspectable evidence and source credits visible with zero horizontal overflow.
   - **Neutral chrome:** unbranded map UI with no tool, library, platform or author names or watermarks in visible frames; omit decorative zoom or compass stacks unless the story requires them.
2. **Inspection response schema v2** (backward-compatible with v1 string answers for P6 replay):
   - Per frame (`file -> record`): `{ layout: 'article'|'sidebar'|'overlay'|'map'|'other'|'blank', explicitCue: 'none'|'branding', chrome: 'none'|'nav-controls'|'other', note?: string }`.
   - **Hard failures:** any `explicitCue !== 'none'`, any missing/blank/repeated frame on a built run, or any `view/layout` exclusive to one production family across more than one task.
   - **Audit warnings (always printed in the full summary):** shared-but-skewed `view/layout` distributions (for example, ≥ 75% in one family and ≤ 25% in the other) and family-exclusive `chrome` across more than one task.
3. **Inspection-only `rehearsal` phase in `blind-pack.mjs`:**
   - Permitted only with `--inspect` (`inspection = true`); always throws if used to generate a rating or scoring pack.
   - Restricts tasks strictly to `T1`–`T3`, requiring at least two development tasks and both `imperative` (`C1`) and `declarative` (`C2`–`C4`) families so `checkCues` exercises the cross-task family-exclusivity rule.

## Sessions

Run `3.7A`, `3.7B` and `3.7C` in parallel in separate worktrees from the same base commit. Their file footprints are disjoint.

### 3.7A · Cue-screen rubric, diagnostics and sampling hardening

**Owned files:**

- `eval/rubric/blind-pack.mjs`
- `eval/rubric/neutrality.mjs`
- `eval/results/replacement/audit-pack.mjs`
- `eval/results/replacement/audit-pack.test.mjs`
- `eval/reader-study/studies.test.mjs`
- `eval/analysis/README.md`

**Scope:**

1. Update the `inspect` UI in `blind-pack.mjs` to collect `layout`, `explicitCue`, `chrome` and optional `note` independently. State clearly in neutral wording that generic unbranded map widgets (zoom `+/-`, compass/north arrow, scale bar, slider) are recorded under `chrome`, whereas `explicitCue` is reserved for explicit tool, library, platform, author, model or condition names, logos or watermarks.
2. Refactor `checkCues` to evaluate all rules before throwing (collecting every explicit cue and every family-exclusive recurring `view/layout`) and print a structured private summary via `--cues` (family × layout counts per viewport, skew warnings for shared-but-uneven layouts and family-exclusive chrome warnings). Preserve v1 string-answer compatibility for archived P6 responses.
3. Add the inspection-only `rehearsal` phase (`T1`–`T3` only, rejected for scoring packs).
4. Add an automated visible-DOM leak guard in `audit-pack.mjs` that inspects `outcome.json` `blocks` on frames selected by `sequence()` and flags or rejects any frame whose visible text matches explicit branding or experimental identifiers (`mapbard`, `C1`–`C4`, `P1`–`P6`, `M1`–`M6`), preventing accidental `.mb-outro` leakage on short stories. Document the updated inspection fields and `sequence` sampling edge cases in `eval/analysis/README.md`.
5. Expand `studies.test.mjs` and `audit-pack.test.mjs` for v2 Playwright round-trip, v1 backward compatibility, unbranded `nav-controls` chrome warnings vs explicit branding failures, layout skew warnings, `rehearsal` rating rejection and DOM-text leak rejection.

### 3.7B · Shared spatial layout brief and versioned reference parity

**Owned files:**

- `eval/harness/reference/v2/layout-brief.md` (new)
- `eval/harness/reference/v2/browser.md` (new)
- `eval/harness/reference/v2/manifest.md` (new)
- `eval/harness/references.mjs`
- `eval/harness/references.test.mjs`
- `eval/harness/broker.test.mjs`

**Scope:**

1. Leave the four P6 reference files in `eval/harness/reference/` byte-identical so P6's digest (`653684ae...`) and prompt reconstruction stay intact.
2. Add `eval/harness/reference/v2/layout-brief.md` implementing the shared spatial layout contract identically for all arms (`C1`, `C2`, `C2.5`, `C3`, `C4`), delivered inline in `guide.md` and as `layout-brief.md` under the candidate `v2` bundle.
3. Add `eval/harness/reference/v2/manifest.md` and `eval/harness/reference/v2/browser.md` at matched detail level:
   - `v2/manifest.md` adds a concise spatial summary of `sidecar`/`split` (beside map) vs `overlay-cards`/`full-bleed` (over map) and phone bottom-sheet behavior so declarative authors use both options instead of defaulting to `sidecar`.
   - `v2/browser.md` adds an equally concise responsive CSS note (persistent full-viewport `#map` with a side column or overlay card/caption on desktop, compact bottom sheet/card on phone, `map.resize()` on layout changes and minimal unbranded controls) without providing a boilerplate template or forcing visual uniformity.
4. Expose versioned bundle resolution (`referenceText(arm, 'v1' | 'v2')`, `withReference(docs, arm, version)` and pinned `candidateReferencesDigest`) in `references.mjs` without modifying `P6` or confirmatory protocol guards.
5. Expand `references.test.mjs` and `broker.test.mjs` to verify P6 digest stability, byte-identical `layout-brief.md` across all five arms, zero task/benchmark/diagnostic leakage, balanced character budgets between `C1` and `C2`–`C4` and strict arm boundaries.

### 3.7C · Zero-quota development rehearsal (`T1`–`T3`) and C1 fairness audit

**Owned files:**

- `eval/results/replacement/rehearse-layout.mjs` (new)
- `eval/results/replacement/rehearse-layout.test.mjs` (new)
- `docs/m3-eval/3.7C-fairness-and-sampling.md` (new)

**Scope:**

1. Build `rehearse-layout.mjs` to stage **only `T1`, `T2` and `T3`** via `stage()` in [inputs.mjs](../../eval/harness/inputs.mjs) into a fresh external directory outside Git (hard error on `T4`–`T9`) and produce **12 paired development specimens** following the shared layout contract:
   - 3 development tasks (`T1`, `T2`, `T3`) × 2 production families (`C1` imperative HTML/CSS/MapLibre + local vendor bundle vs declarative MapBard compiled from workspace packages) × 2 spatial choices (**beside the map**: C1 side column vs MapBard `sidecar`/`split`; **over the map**: C1 overlay card/caption vs MapBard `overlay-cards`/`full-bleed`), keeping natural visual diversity between families rather than forced clones.
2. Run all 12 specimens through [outcome-browser.mjs](../../eval/harness/outcome-browser.mjs) offline at `1440 × 900` and `390 × 844` (`file:` and `http:`), asserting `boot === true`, `offline === true`, zero console or page errors, zero horizontal overflow, visible canvas data (`drawnShare > 0`), visible units and credits and working evidence inspection on both families and both layouts.
3. Sample 48 distinct stripped PNGs (`12` specimens × `2` desktop + `2` phone) via `sequence()` and emit a manifest ready for `blind-pack.mjs ... rehearsal --inspect`.
4. Write `docs/m3-eval/3.7C-fairness-and-sampling.md` recording:
   - **C1 fairness review:** whether C1 can implement both beside-map and over-map desktop layouts plus the phone sheet within 25 turns, 900 s and 98,304 bytes using only the existing vendor bundle and `v2/browser.md`, without handicapping C1 or forcing identical designs.
   - **Sampling policy review:** behavior of `sequence()` (1/3 and 2/3 interior scroll) across short and multi-scene stories in both families, including `.mb-outro` safety and single-screen edge cases.
   - **Phone-silhouette assessment:** private side-by-side inspection of the 24 phone frames checking whether MapBard's inset rounded bottom card still visually diverges from C1's phone bottom sheet.
5. Add `rehearse-layout.test.mjs` testing the `T1`–`T3` allow-list (`T4`–`T9` rejected), external-path guard and manifest/sampling invariants.

## Lead integration and blind re-inspection

The lead also checks the direct [score entry point](../../eval/analysis/score.mjs).
It accepts private keys independently of pack generation, so it must reject
rehearsal and metadata-only entries even with a complete ratings form.

1. **Merge order:** integrate `3.7A`, then `3.7B`, then `3.7C`, connecting `rehearse-layout.mjs` to `3.7A`'s `rehearsal` phase and `3.7B`'s `v2` layout brief.
2. **Automated checks:**
   ```sh
   pnpm -r build
   pnpm lint
   pnpm test
   pnpm exec vitest run eval/benchmarks.test.mjs
   node --test eval/harness/*.test.mjs eval/reader-study/studies.test.mjs eval/results/replacement/*.test.mjs
   ```
   Also verify that archived P6 responses still fail cleanly under v1 compatibility in `blind-pack.mjs --cues`.
3. **Anonymous development pack:** run `rehearse-layout.mjs` and `blind-pack.mjs ... rehearsal --inspect` to a fresh directory outside Git (`12` specimens, `48` distinct stripped PNGs) and pass `neutrality.mjs --audit`.
4. **Independent blind AI re-inspection:** run three separate fresh AI sessions with identical blinded instructions (no prior findings, condition assignments or cross-reviewer visibility). Verify all `3 × 48 = 144` image SHA-256 hashes, map ordered responses back to anonymous filenames and run `node eval/rubric/blind-pack.mjs --cues` separately for each response set. Note honestly that same-model AI reviewers may have correlated errors and cannot establish human blinding.
5. **Closeout note:** record all results, contingency tables, C1 fairness and sampling policy findings and go/no-go decision in `docs/m3-eval/3.7A.md`, and add one log line to [STATUS.md](../STATUS.md).

## Done-when criteria and open gates

**As built on 2026-12-25.** [All three inspections](3.7A.md#independent-inspection)
failed on `phone/sidebar`. The [fairness review](3.7C-fairness-and-sampling.md)
also found a distance-scale difference. The [Wave 3.8 follow-up](3.8A.md)
implemented the scoped phone plan. All three new inspections passed on
the fresh development pack. The original responses still fail on replay.
Both waves closed after the [canonical Ubuntu refresh](3.8A.md#canonical-ubuntu-refresh)
passed all 260 visual comparisons. Stage 3 remains open.

**Wave 3.7 closes when:**

- All workspace, benchmark-integrity and evaluation tests pass, with P6 replay and frozen manifests unchanged.
- All 12 paired `T1`–`T3` development specimens boot offline at `1440 × 900` and `390 × 844` with visible maps, prose, units, evidence and credits and zero horizontal overflow or remote requests.
- All three blind AI inspections pass `--cues` on the 48-frame `T1`–`T3` anonymous pack with zero explicit cues, zero family-exclusive recurring layouts at desktop or phone, zero family-exclusive chrome warnings and documented contingency balance.

**Conditional follow-up trigger:** if `--cues` still fails on **phone** specifically because MapBard's inset rounded `PHONE_SHEET` separates from C1's docked bottom sheet, record that exact finding in `docs/m3-eval/3.7A.md` and plan a scoped renderer follow-up (docked bottom-sheet phone variant for `sidecar`/`split` plus refreshed Linux goldens) before freezing a new runtime.

**Still open after Wave 3.7:** human blinding verification, owner approval of the `v2` layout brief, C1 fairness and sampling policy, freezing a new runtime with Wave 3.6 (+ any renderer change), a new prospective pilot cohort ID and neutral qualification, M1–M6 access verification and the 144 Hz RTX 4070 timing check.
