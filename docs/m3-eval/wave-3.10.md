# Wave 3.10 · Prospective `P7` pilot, independent audits, human blinding and `eval-protocol-v1` freeze

**2026-12-26 · [No-go after period one](3.10A.md).** All five launched
workers faulted. The lead sealed the partial matrix before the three
audits. The original acceptance criteria below remain in force. Do not
resume P7 or fill missing cells from another cohort.

Planned 2026-12-26 to execute after [Wave 3.9](wave-3.9.md) freezes the `0.6.1`
runtime and wires cohort `P7` (`pilot-v7`). **Stage 3 closes only if every
prospective gate in [3.3A.md](3.3A.md#prospective-acceptance-criteria) passes
and the immutable `eval-protocol-v1` tag is created.**

## Purpose

Wave 3.10 tests the complete `0.6.1` runtime and approved `v2` layout brief
under **live, unscripted authoring** across all 25 pilot cells
(`T1, T4, T5, T7, T8 × C1, C2, C2.5, C3, C4`), runs three parallel independent
verification sessions on the sealed archive and live `M1`–`M6` endpoints, and
executes the Stage 3 go/no-go freeze decision.

## Guardrails

- **Never touch unexposed held-out tasks `T6` or `T9`.** Pilot exposure stays
  restricted to `T1` (development) and `T4, T5, T7, T8` (disclosed pilot-exposed
  domains). Keep all pilot trajectories separate from confirmatory inference.
- **No selective reruns, pooling or silent fallbacks.** On a worker fault or
  quota interruption, finish collecting the launched period, halt the cohort
  and preserve every record intact.
- **Seal before audit.** Archive all raw `P7` artifacts outside Git
  (`out/m3/pilot-v7/private.tar` + SHA-256) before branching the parallel audit
  sessions. Never commit raw author transcripts, generated pages, private keys,
  answer keys or unredacted captures.
- **Push and paid confirmatory runs remain gated.** Do not push tags or launch
  Stage 4 without explicit owner authorization.

## Phase 1 · Lead preflight, qualification and `P7` execution (sequential)

Run Phase 1 serially on a clean post-Wave 3.9 tree before launching the three
parallel audit sessions.

1. **Preflight & quota check:**
   - Verify `MAPBARD_RUNTIME` matches `docs/m3-eval/release-0.6.1.sha256` and
     the recorded Wave 3.9 `installed.json` and `vendor.json` SHA-256 digests.
   - Verify `eval/benchmarks/MANIFEST.sha256` (125 files) and `v2`
     `candidateReferencesDigest` (`d646c2dc...`).
   - Record available quota/rate-limit headroom before qualification (expecting
     ~14–16M input tokens across 25 cells if P5/P6 activity repeats).
2. **Fresh metered neutral qualification:**
   ```sh
   node eval/harness/qualify.mjs P7 <EXTERNAL_QUAL_DIR>
   ```
   Confirm `qualified === true`, `metered === true`, `status === 'submitted'`,
   `v2` `C1` prompt match and passing desktop/phone route and stop pixel checks.
   Record `<QUAL_SHA256>` of `<EXTERNAL_QUAL_DIR>/run.json`.
3. **25-cell `P7` pilot matrix:**
   ```sh
   MAPBARD_QUALIFICATION=<EXTERNAL_QUAL_DIR> node eval/harness/pilot-matrix.mjs P7 <EXTERNAL_MATRIX_DIR> <QUAL_SHA256>
   ```
   Five concurrent periods (`T4` dispatched first per period, canonical task
   order archived), 25 actions and 900 seconds per cell.
4. **Seal private archive:** package qualification, all 25 cells, prompt records,
   snapshots and outcomes into ignored `out/m3/pilot-v7/private.tar`, verify
   byte-for-byte SHA-256 and record the digest for the three parallel audit
   sessions.

## Shared audit contracts

Freeze these inputs before branching `3.10A`, `3.10B` and `3.10C`:

- Read-only `P7` matrix root `<EXTERNAL_MATRIX_DIR>`, qualification root
  `<EXTERNAL_QUAL_DIR>`, sealed archive SHA-256 and `0.6.1` runtime root.
- Zero modification of any `P7` run directory, snapshot, outcome or archive.
- All three sessions audit independently against the exact same `matrix.json`
  SHA-256 and write to strictly disjoint repository files.

## Phase 2 · Parallel verification sessions

Run `3.10A`, `3.10B` and `3.10C` in parallel in separate worktrees from the same
post-Wave 3.9 commit. Their file footprints are strictly disjoint.

### 3.10A · Matrix integrity, browser parity and linked-view audit

**Owned files:**

- `eval/results/replacement/pilot-v7.json` (new, public counts and digests only)
- `eval/results/replacement/linked-probe.mjs`, its offline browser adapters and tests
- `docs/m3-eval/3.10A-matrix-and-browser.md` (new)

**Scope:**

1. Run `node eval/results/replacement/summarize.mjs <EXTERNAL_MATRIX_DIR>` to
   verify all 25 scheduled cells, qualification and `0.6.1` release digests,
   unchanged input inventories, `v2` prompt reconstruction, complete token
   metering, zero harness faults and zero late dispatches. Export public summary
   counts and digests to `eval/results/replacement/pilot-v7.json`.
2. Audit **Criterion 2** ([3.3A.md](3.3A.md#prospective-acceptance-criteria)):
   - Confirm at least one matched held-out task (`T4`, `T5`, `T7` or `T8`)
     renders real source data across all five arms (`C1`–`C4`) with offline
     `file:` and `http:` boot, zero logged errors, zero external requests and
     visible data at both `1440 × 900` and `390 × 844`.
   - The existing supplemental probe is specific to T8 in P5 and P6.
     After sealing P7, adapt it to the eligible publications, verify
     the P7 summary and artifact hashes, and preserve the historical paths.
     Run `eval/results/replacement/linked-probe.mjs` on eligible `T7`
     four-panel and `T8` synchronized comparison builds in isolated offline
     Chromium to confirm genuine paired map motion and map ↔ chart selection at
     both widths (preserving common probe scores separately).
3. Record full public counts, token/usage tables, C1 vs C2–C4 turn/time
   telemetry (checking whether live C1 authors complete within 25 turns and
   900 seconds under the `v2` brief) and linked-view findings in
   `docs/m3-eval/3.10A-matrix-and-browser.md`.

### 3.10B · Held-out number-lint adjudication and zero-FP gate

**Owned files:**

- `eval/results/replacement/lint-v7.json` (new, public counts and digests only)
- `docs/m3-eval/3.10B-number-lint.md` (new)

**Scope:**

1. Run `node eval/results/replacement/lint.mjs <EXTERNAL_MATRIX_DIR> <PRIVATE_LINT_INVENTORY>`
   across every held-out `C2.5`, `C3` and `C4` check and terminal snapshot
   reaching number lint (including rejected and corrected drafts).
2. Independently adjudicate every alert and negative opportunity against the
   raw benchmark sources, `CREDITS.md` notices and lock calculation traces
   (never using the linter as its own oracle), separating:
   - Unbound warnings vs contradictions,
   - Raw vs deduplicated counts (by project, text surface, span and value),
   - Literal spans vs binding edges,
   - `FP / (FP + TN)` vs `FP / all alerts`.
3. Enforce **Criterion 3** ([3.3A.md](3.3A.md#prospective-acceptance-criteria)):
   require ≥ 1 held-out project per evidence arm (`C2.5`, `C3`, `C4`), real
   literal/binding exposure, nonempty adjudicated negative set, **zero false
   positives (`FP = 0`)** and zero unresolved alerts. Export public aggregates
   to `eval/results/replacement/lint-v7.json` and document findings in
   `docs/m3-eval/3.10B-number-lint.md`.

### 3.10C · Blind visual inspection, human blinding check and `M1`–`M6` live attestation

**Owned files:**

- `docs/m3-eval/3.10C-blinding-and-models.md` (new)
- `eval/harness/MODELS.md`
- `eval/harness/models.json` (only if owner approves updating a legacy or
  unavailable confirmatory pin before freeze)

**Scope:**

1. **Anonymous `P7` inspection pack:** run
   `node eval/results/replacement/audit-pack.mjs <EXTERNAL_MATRIX_DIR> <PRIVATE_PACK_DIR>`
   (`sequence` sampling, 25 specimens, 100 stripped PNGs, 3 stratified guess
   prompts, automated DOM-text branding check) and pass
   `node eval/rubric/neutrality.mjs --audit <PRIVATE_PACK_DIR>/pack`.
2. **Independent blind inspections (AI + human):**
   - Collect three fresh isolated blind AI inspections on the 100 anonymous
     frames (zero prior findings, condition assignments or cross-reviewer
     visibility; verify all `3 × 100 = 300` image SHA-256 hashes).
   - Collect at least one **independent human blinding inspection** on the same
     public `review/` folder (never sharing `private.json`, task/arm labels or
     prior AI notes).
   - Run `node eval/rubric/blind-pack.mjs --cues` separately for every AI and
     human response file. Enforce **Criterion 4**: zero explicit branding leaks,
     zero family-exclusive recurring layouts at desktop or phone, and explicit
     review of any shared-layout skew or scale/chrome warnings (for example,
     checking whether live C1 authors followed the dual-scale guidance).
3. **Live `M1`–`M6` access and serving attestation:**
   - Run `node eval/harness/preflight-models.mjs` against configured live
     Anthropic/OpenAI credentials and local `127.0.0.1:18931` Qwen3-Coder
     servers.
   - Verify active entitlements, current public pricing triples, absence of
     hidden middleware, exact served model IDs/revisions and local hardware +
     serving build digests. Flag any deprecated/legacy pin (such as
     `claude-opus-5-5`) for owner approval before modifying `models.json`.
4. Document the complete blinding tables (AI + human separately) and `M1`–`M6`
   attestation matrix in `docs/m3-eval/3.10C-blinding-and-models.md` and update
   the catalog review section of `eval/harness/MODELS.md`.

## Phase 3 · Lead integration, freeze verdict and `eval-protocol-v1` tag

1. **Merge order:** integrate `3.10A`, then `3.10B`, then `3.10C`.
2. **Final automated verification:**
   ```sh
   pnpm -r build
   pnpm lint
   pnpm test
   pnpm exec vitest run eval/benchmarks.test.mjs
   node --test eval/harness/*.test.mjs eval/reader-study/studies.test.mjs eval/results/replacement/*.test.mjs
   ```
   Verify `git status --porcelain -- eval docs/m3-eval` is completely clean
   (required by `requireProtocol()` in `eval/harness/run-ablation.mjs`).
3. **Closeout report:** synthesize all five criteria from `3.3A.md` in
   `docs/m3-eval/3.10A.md`, update [decisions.md](decisions.md),
   [experiment-readiness.md](../experiment-readiness.md) and one log line in
   [STATUS.md](../STATUS.md).
4. **Go / No-Go Stage 3 freeze:**
   - **Go (close Stage 3):** only if all five criteria pass (`25/25` fault-free
     matrix, matched held-out + linked view pass, `0` held-out number-lint false
     positives across drafts and finals, passing AI + human blind cue screens
     with no unresolved layout/chrome cues, verified `M1`–`M6` live access and
     explicit owner sign-off on pins + C1 fairness). Commit final closeout docs
     and create the immutable annotated git tag **`eval-protocol-v1`** locally
     (push only when authorized by the owner).
   - **No-Go (hold Stage 3):** if any gate fails, preserve the sealed `pilot-v7`
     archive and audit reports intact, withhold `eval-protocol-v1`, keep Stage 4
     locked and record the exact blocking defect without selective retries.

## Done-when criteria and carried-forward gates

**Wave 3.10 and Stage 3 close when:**

- `P7` passes all five prospective gates in [3.3A.md](3.3A.md#prospective-acceptance-criteria)
  on the frozen `0.6.1` runtime and approved `v2` brief.
- Independent human blinding review and live `M1`–`M6` attestation pass and
  owner sign-off is recorded in [decisions.md](decisions.md).
- The annotated tag **`eval-protocol-v1`** points to the verified commit with a
  clean `eval/` and `docs/m3-eval/` tree.

**Carried forward to Stage 4 / release:**

- `T4, T5, T7, T8` remain disclosed as pilot-exposed; `T6` and `T9` stay
  unexposed until confirmatory Stage 4 runs.
- The **144 Hz RTX 4070 hardware timing check** ([decisions.md](decisions.md#wave-14))
  remains required before any release or paper performance claim if not
  completed on that GPU during Stage 3.
- Confirmatory 702-run execution, 36 drift runs, external $R \ge 3$ expert
  scoring and $N \ge 60$ ethics-approved reader studies belong to Stage 4.
