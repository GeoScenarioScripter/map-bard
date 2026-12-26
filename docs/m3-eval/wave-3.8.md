# Wave 3.8 · Docked phone sheet, distance-scale parity and development re-inspection

Planned 2026-12-25 in response to the [Wave 3.7 inspection](3.7A.md#independent-inspection)
and [C1 fairness review](3.7C-fairness-and-sampling.md#phone-inspection).
**Waves 3.7 and 3.8 closed on 2026-12-25. Stage 3 remains open.** This wave spends zero pilot quota, leaves
all held-out tasks (`T4`–`T9`) untouched and preserves the frozen `0.6.0`
tarballs, corpus manifest, P6 records and Wave 3.7 inspection responses.

## Triggering findings

In [3.7A.md](3.7A.md#independent-inspection), Birch, Cedar and Pine agreed on
48 of 48 frames. Desktop layouts were balanced (`6/6` sidebar and `6/6` overlay
in both families) and no explicit branding or navigation-control cue appeared.
Two issues remain before a new runtime freeze or pilot can be considered.

| Finding in `3.7A.md`                                                                                                                           | Root cause                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Blocking phone layout cue (`phone/sidebar`).** All three reviewers coded `6` docked full-width sheets for C1 and `0` for C4 (`12/12` inset). | [style.css](../../packages/renderer/runtime/style.css) renders every layout as an inset rounded bottom card at `<= 640px`, even for beside-map layouts (`sidecar`, `split`, `chapter`).                                                                          |
| **Unscreened distance-scale split.** All 48 frames showed a kilometre scale, while all 24 C4 frames (and `0` C1 frames) also showed miles.     | [compiled.ts](../../packages/renderer/src/compiled.ts) hardcodes `['metric', 'imperial']`, [v2/browser.md](../../eval/harness/reference/v2/browser.md) omits `ScaleControl`, and [blind-pack.mjs](../../eval/rubric/blind-pack.mjs) groups scales under `other`. |

## Settled decisions

1. **Phone `chapter` data scenes join `sidecar` and `split` as docked full-width sheets.**
   [layouts.ts](../../packages/knowledge/src/layouts.ts) and [layouts.test.ts](../../packages/knowledge/src/layouts.test.ts)
   define `chapter` data scenes as the `sidecar` frame. Keeping one rule across
   templates avoids an arbitrary desktop/phone split:
   - **Beside-map layouts (`sidecar`, `split`, `chapter` data scenes)** → full-width, edge-docked bottom sheet on phone (`<= 640px`).
   - **Over-map layouts (`overlay-cards`, `full-bleed`)** → inset floating bottom card on phone (`<= 640px`).
2. **Align distance scales through the shared `v2` brief, `v2/browser.md` and refined chrome inspection codes.**
   Keep MapBard's dual `['metric', 'imperial']` `ScaleControl` default in
   `compiled.ts` unchanged so desktop goldens and dual-unit readability stay
   intact. If a future pilot still trips a `scale-dual` chrome warning because
   live C1 authors omit the second unit bar, add an optional `scaleBar` setting
   defaulting to `'both'` in a later wave rather than changing defaults now.

## Guardrails

- **Zero pilot quota and zero held-out exposure.** Rehearse only on `T1`–`T3`.
  Never stage, inspect or tune on `T4`–`T9` (especially unexposed `T6` and `T9`).
- **Keep frozen artifacts, P6 replay and Wave 3.7 responses intact.** Do not
  modify [release-0.6.0.sha256](release-0.6.0.sha256), `eval/benchmarks/MANIFEST.sha256`,
  archived `P1`–`P6` records, P6's pinned `v1` `referencesDigest` (`653684ae...`)
  or archived Wave 3.7 response files.
- **No schema or compiled-spec version bump.** `PHONE_SHEET` in `layouts.ts`
  and `cameraPadding` / `reservedArea` in [layout.ts](../../packages/renderer/player/layout.ts)
  already reserve full-width bottom `42vh`. Keep compiled spec `0.7.0`, desktop
  goldens and both `full-bleed` golden sets (`gallery-evidence`,
  `migration-flows`) untouched.

## Shared contracts

Freeze these three contracts before branching the parallel worktrees.

1. **Phone sheet silhouette by layout family (`<= 640px`):**
   - `sidecar`, `split` and `chapter` data scenes: `#story` removes horizontal
     gutter padding; `.scene-card` docks flush to left, right and bottom edges
     (`margin-bottom: 0`, `border-radius: 0`, `border-left: 0`, `border-right: 0`,
     `border-bottom: 0`, top border/accent rule, `padding-bottom` honoring
     `env(safe-area-inset-bottom)`), within the existing `42vh` reserve.
     Bookends (`.mb-intro`, `.mb-outro`) and chapter title stops (`.mb-chapter-panel`)
     retain their own full-screen framing.
   - `overlay-cards` and `full-bleed`: unchanged inset floating card with
     side/bottom gutters, border radius and shadow.
2. **Inspection chrome vocabulary v3** (backward-compatible with v1 strings and v2 objects):
   - Expand `chrome` in `blind-pack.mjs` from `['none', 'nav-controls', 'other']`
     to `['none', 'nav-controls', 'scale-single', 'scale-dual', 'other']` so
     single-unit vs dual-unit distance scales are screened explicitly instead
     of collapsing into `other`.
   - Preserve exact decoding of archived v1 (`P6`) and v2 (`Wave 3.7`) response
     files without reinterpreting prior `other` answers.
3. **Updated opt-in `v2` development brief & browser reference:**
   - Update [v2/layout-brief.md](../../eval/harness/reference/v2/layout-brief.md)
     with one neutral line stating that when a distance scale bar is shown,
     use dual metric and imperial units so scale cues stay comparable across
     families.
   - Update [v2/browser.md](../../eval/harness/reference/v2/browser.md) with one
     concise line documenting `new maplibregl.ScaleControl({ unit })` (`metric`,
     `imperial`) and update [v2/manifest.md](../../eval/harness/reference/v2/manifest.md)
     with one concise phrase distinguishing docked phone sheets (`sidecar`,
     `split`, `chapter`) from inset phone cards (`overlay-cards`, `full-bleed`).
   - Pin the new `candidateReferencesDigest` in [references.mjs](../../eval/harness/references.mjs)
     (recording the superseded Wave 3.7 digest in `3.8A.md`).

## Sessions

Run `3.8A`, `3.8B` and `3.8C` in parallel in separate worktrees from the same
base commit (`9ee70b8` or its planning tip). Their file footprints are disjoint.

### 3.8A · Docked phone sheet in renderer and player QA

**Owned files:**

- `packages/renderer/runtime/style.css`
- `packages/renderer/player/layout.ts` for the measured rail collision at
  641 px. In the 641–768 px range, keep the rail clear of sidecar and
  overlay prose and reserve space above the map for it. Preserve phone
  and wide-desktop camera behavior.
- `packages/renderer/player/layout.test.ts` (and/or `packages/renderer/src/compiled.test.ts`)
- `tests/v4.smoke.mjs` (or targeted phone regression in `tests/`)
- `skills/mapbard/layout.md`

**Scope:**

1. Implement the docked full-width phone sheet rules in `packages/renderer/runtime/style.css`
   at `@media (max-width: 640px)` scoped specifically to
   `[data-mb-layout='sidecar']`, `[data-mb-layout='split']` and
   `[data-mb-layout='chapter']` data `.scene-card` elements, leaving
   `overlay-cards`, `full-bleed`, `.mb-intro-panel` and `.mb-chapter-panel` intact.
2. Verify in Playwright at `390 × 844` (and `640 × 844`, `641 × 844`) across
   `sidecar`, `split`, `chapter`, `overlay-cards` and `full-bleed` stories
   (including `potomac-evidence`, `potomac-night-evidence`, `gallery-comparison`,
   `gallery-chapter` and `gallery-evidence`):
   - Map camera padding, legends, scale bars, attribution and pause button sit
     cleanly above the docked sheet without clipping or overlap.
   - Card scrolling, keyboard focus rings, linked comparison dividers/charts,
     evidence popovers/dialogs and safe-area bottom padding behave cleanly with
     zero horizontal overflow.
   - `overlay-cards` and `full-bleed` phone geometry is byte-identical to before.
3. Update `skills/mapbard/layout.md` to document docked phone sheets (`sidecar`,
   `split`, `chapter`) vs inset phone cards (`overlay-cards`, `full-bleed`).
4. Do **not** regenerate Linux goldens inside this session if running on Windows;
   leave canonical Linux golden refresh to Lead integration in the pinned
   Playwright Noble container.

### 3.8B · Chrome inspection granularity and `v2` distance-scale parity

**Owned files:**

- `eval/rubric/blind-pack.mjs`
- `eval/reader-study/studies.test.mjs`
- `eval/analysis/README.md`
- `eval/harness/reference/v2/layout-brief.md`
- `eval/harness/reference/v2/browser.md`
- `eval/harness/reference/v2/manifest.md`
- `eval/harness/references.mjs`
- `eval/harness/references.test.mjs`

**Scope:**

1. Expand `chrome` in `blind-pack.mjs` to `['none', 'nav-controls', 'scale-single', 'scale-dual', 'other']`
   and update the wrapping inspection form label/options so the phone inspection
   UI stays within `390px` with zero horizontal overflow.
2. Preserve full backward compatibility for archived v1 (`P6`) and v2 (`Wave 3.7`)
   response JSONs; verify in `studies.test.mjs` that:
   - `scale-dual` in one family and `scale-single` in the other across `> 1`
     task produces explicit family-exclusive chrome warnings.
   - Shared `scale-dual` across both families produces zero chrome warnings.
   - Playwright phone check (`390 × 844`) on the updated inspection form has
     zero horizontal overflow.
3. Add the distance-scale guidance to `v2/layout-brief.md`, the `ScaleControl`
   note to `v2/browser.md` and the docked-vs-inset phone note to `v2/manifest.md`,
   keeping character counts balanced between `C1` and `C2`–`C4` and pinning the
   updated `candidateReferencesDigest` in `references.mjs`.
4. Update `eval/analysis/README.md` and `eval/harness/references.test.mjs`
   (keeping P6 `v1` digest tests untouched).

### 3.8C · Development rehearsal scale alignment and phone checks

**Owned files:**

- `eval/results/replacement/rehearse-layout.mjs`
- `eval/results/replacement/rehearse-layout.test.mjs`
- `eval/harness/outcome-browser.mjs` for an opt-in check after the standard
  captures. Reuse the same offline browser visits and request guards to
  test both sampled stops over both transports. Leave default captures
  and pilot results unchanged.

**Scope:**

1. Update the six C1 `T1`–`T3` development excerpts in `rehearse-layout.mjs` to
   use standard `maplibregl.ScaleControl` with matching metric + imperial units
   positioned clear of the phone sheet and legends, while keeping natural C1
   visual diversity (distinct palette, typography, right-column desktop placement,
   separate evidence button).
2. Add an automated DOM assertion in `rehearse-layout.mjs` verifying that all
   48 selected frames expose matching distance-scale units (both metric and
   imperial), positive canvas drawn share, zero horizontal overflow, visible
   units/credits and working Escape-dismissible evidence dialogs.
3. Expand `rehearse-layout.test.mjs` to cover the scale-unit parity assertion
   and preserve the strict `T1`–`T3` allow-list (`T4`–`T9` rejected) and
   external-path guards.

## Lead integration, Linux goldens and blind re-inspection

1. **Merge order:** integrate `3.8A`, then `3.8B`, then `3.8C`.
2. **Linux golden refresh (scoped to affected phone captures only):**
   - Run offline visual comparisons in the pinned Linux Playwright container
     across all 10 projects with `goldens/`.
   - Confirm **zero** desktop golden diffs across all 10 projects and **zero**
     phone golden diffs on the two `full-bleed` projects (`gallery-evidence`,
     `migration-flows`).
   - Visually inspect every changed phone capture across the eight beside-map
     projects (`potomac`, `potomac-night`, `allegheny-front`, `gallery-comparison`,
     `gallery-chapter`, `gallery-deck`, `gallery-maplibre`, `gallery-three`),
     then regenerate and commit **only** those inspected phone Linux goldens
     (keeping all tolerances and thresholds unchanged).
3. **Full automated verification:**
   ```sh
   pnpm -r build
   pnpm lint
   pnpm test
   pnpm exec vitest run eval/benchmarks.test.mjs
   node --test eval/harness/*.test.mjs eval/reader-study/studies.test.mjs eval/results/replacement/*.test.mjs
   ```
   Verify archived `P6` (v1) and `Wave 3.7` (v2) response files still reproduce
   their exact historical failures under `blind-pack.mjs --cues`.
4. **Fresh anonymous development pack & blind AI re-inspection:**
   - Run `rehearse-layout.mjs`, `blind-pack.mjs ... rehearsal --inspect` and
     `neutrality.mjs --audit` into fresh external directories (`12` specimens,
     `48` distinct stripped PNGs).
   - Run three separate fresh AI inspection sessions with identical blinded
     instructions (no prior findings, condition assignments or cross-reviewer
     visibility). Verify all `3 × 48 = 144` SHA-256 image hashes, map ordered
     responses back to anonymous filenames and run `blind-pack.mjs --cues`
     separately for each reviewer.
5. **Closeout note:** record the golden diff inventory, rehearsal browser checks,
   blind AI re-inspection tables, C1 fairness addendum and Wave 3.7 closure
   verdict in `docs/m3-eval/3.8A.md`, update [wave-3.7.md](wave-3.7.md) as-built
   status and add one log line to [STATUS.md](../STATUS.md).

## Done-when criteria and open gates

**As built on 2026-12-25.** [The integration report](3.8A.md) records
the three parallel changes, 108 reviewed phone references, 48 offline
visits and three passing blind inspections. The local Linux rerun passed
258 of 260 comparisons. Both failures also occur on the planning commit.
The owner authorized a [separate Ubuntu refresh](3.8A.md#canonical-ubuntu-refresh)
of those two evidence panels. All ten visual jobs then passed with 260
comparisons and zero mismatches. No tolerance or manifest changed.

**Wave 3.8 (and Wave 3.7) close when:**

- Workspace build, lint, full tests, benchmark integrity tests, all evaluation
  tests and Linux visual comparisons pass with zero unexpected desktop or
  `full-bleed` diffs and visually verified docked-sheet phone goldens.
- All 12 paired `T1`–`T3` development specimens pass offline browser, dialog,
  overflow and scale-unit parity checks across all 48 visits.
- All three fresh blind AI inspections pass `blind-pack.mjs --cues` on the
  48-frame `T1`–`T3` anonymous pack with zero explicit cues, zero
  family-exclusive recurring layouts at desktop or phone (`phone/sidebar` and
  `phone/overlay` both shared across families), zero skew warnings and zero
  family-exclusive chrome warnings (`scale-single` / `scale-dual` / `nav-controls`).

**Still open after Wave 3.8:** human blinding verification (same-model AI
reviewers cannot establish human blinding), owner approval of the updated `v2`
brief, C1 fairness and sampling policy, freezing a new runtime incorporating
Wave 3.6 + Wave 3.8 changes, a new prospective pilot cohort ID and neutral
qualification, M1–M6 access verification and the 144 Hz RTX 4070 timing check.
