# Wave 3.9 · 0.6.1 runtime freeze, `P7` cohort wiring and `M1`–`M6` preflight prep

Planned 2026-12-26 following the closure of [Waves 3.7 and 3.8](3.8A.md#checks-and-decision).
**Stage 3 remains open.** This wave spends zero pilot quota, leaves all held-out
tasks (`T4`–`T9`) untouched and preserves the frozen `0.6.0` tarballs, historical
`0.6.0` validator observations, corpus manifest (`MANIFEST.sha256`) and archived
`P1`–`P6` records.

## Purpose

**[As built](3.9A.md) on 2026-12-26.** All three sessions merged locally.
The 0.6.1 archive and inventory checks, isolated validator, offline rehearsal
and regression checks passed. The [owner decisions](decisions.md#wave-39)
cover the local freeze. P7 execution belongs to Wave 3.10.

The workspace now carries three sets of verified fixes that are absent from the
frozen `0.6.0` consumer tarballs:

1. Malformed shared-scale diagnostic fix (`7676484`, [Wave 2.1](decisions.md#wave-21)).
2. Metadata checker and count-trace fixes ([Wave 3.6](3.6A.md)).
3. Docked phone sheets for `sidecar`/`split`/`chapter` and narrow-desktop rail
   padding ([Wave 3.8](3.8A.md)).

Wave 3.9 freezes those workspace packages into an immutable local **`0.6.1`**
tarball set, wires a fresh prospective pilot slot **`P7`** (`pilot-v7`) to the
`0.6.1` runtime and approved `v2` layout brief, and adds a task-free `M1`–`M6`
preflight probe so [Wave 3.10](wave-3.10.md) can execute the prospective pilot
and freeze `eval-protocol-v1`.

## Pre-wave prerequisites (Lead)

Complete these before branching the parallel worktrees:

1. **Commit the four Wave 3.8 closeout doc edits** (`docs/STATUS.md`,
   `docs/m3-eval/3.8A.md`, `docs/m3-eval/wave-3.7.md`, `docs/m3-eval/wave-3.8.md`)
   while leaving unrelated working-tree files untouched.
2. **Record owner sign-off** in [decisions.md](decisions.md) approving:
   - The `v2` shared layout brief and syntax supplements
     (`d646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4`).
   - C1 fairness ([3.7C-fairness-and-sampling.md](3.7C-fairness-and-sampling.md),
     [3.8A.md](3.8A.md#c1-fairness-addendum)).
   - The `sequence` frame-sampling policy and v3 chrome cue-screen rubric.
   - Local patch version `0.6.1` for consumer tarball freeze (no npm publish).

## Guardrails

- **Zero pilot quota and zero held-out exposure.** Do not run author inference
  on any benchmark task (`T1`–`T9`) during Wave 3.9.
- **Preserve all historical `0.6.0` and `P1`–`P6` artifacts.** Do not modify
  [release-0.6.0.sha256](release-0.6.0.sha256), `eval/benchmarks/MANIFEST.sha256`,
  `eval/validator-bench/observations.json`, P6's `v1` `referencesDigest`
  (`653684ae...`) or any archived `P1`–`P6` / Wave 3.7–3.8 inspection records.
- **Keep `COMPILED_VERSION` at `0.7.0` and authored format at `0.3.0`.** No
  schema, compiler or golden changes occur in this wave.

## Shared contracts

Freeze these four contracts before branching `3.9A`, `3.9B` and `3.9C`:

1. **Local release `0.6.1`:** all five workspace packages (`@mapbard/schema`,
   `@mapbard/knowledge`, `@mapbard/core`, `@mapbard/renderer`, `mapbard`) and
   `skills/mapbard/SKILL.md` carry version `0.6.1`. Frozen tarballs live in
   ignored `out/m3/release-0.6.1/` and are verified against committed
   `docs/m3-eval/release-0.6.1.sha256`.
2. **Versioned release verification:** `verifyRelease(dir, version = '0.6.0')`
   in `eval/harness/inputs.mjs` reads `docs/m3-eval/release-<version>.sha256`
   (`'0.6.0'` for `P1`–`P6` historical replay; `'0.6.1'` for `P7` and
   confirmatory `M1`–`M6`). `install.mjs` and `vendor.mjs` accept the target
   release version explicitly and assert all five installed packages match it.
3. **Cohort `P7` (`pilot-v7`) policy:**
   - Uses frozen release `0.6.1`, the pinned `v2` reference bundle
     (`d646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4`) and
     `transcriptBytes: 98304` for both neutral qualification and all 25 cells.
   - Retains 25 actions, 900 seconds, five concurrent periods and T4-first
     dispatch order across `T1, T4, T5, T7, T8 × C1, C2, C2.5, C3, C4`
     (`T6` and `T9` stay outside the pilot).
   - Confirmatory `M1`–`M6` runs use the same `0.6.1` runtime, `v2` reference
     bundle and `98,304`-byte transcript window once `eval-protocol-v1` is tagged.
4. **Task-free `M1`–`M6` preflight contract (`eval/harness/preflight-models.mjs`):**
   - Inspects configured environment credentials, provider endpoints and local
     `http://127.0.0.1:18931` serving metadata without sending any benchmark
     prompt or enabling paid study runs.
   - Emits a structured JSON report per slot (`M1`–`M6`) recording credential
     presence, reachability, served model ID/revision, legacy/deprecation
     warnings and local GGUF/serving attestation fields.

## Sessions

Run `3.9A`, `3.9B` and `3.9C` in parallel in separate worktrees from the same
post-prerequisite base commit. Their file footprints are strictly disjoint.

### 3.9A · Local `0.6.1` package bump and consumer freeze prep

**Owned files:**

- `packages/schema/package.json`
- `packages/knowledge/package.json`
- `packages/core/package.json`
- `packages/renderer/package.json`
- `packages/cli/package.json`
- `packages/schema/CHANGELOG.md`
- `packages/knowledge/CHANGELOG.md`
- `packages/core/CHANGELOG.md`
- `packages/renderer/CHANGELOG.md`
- `packages/cli/CHANGELOG.md`
- `skills/mapbard/SKILL.md`
- `packages/cli/src/cli.test.ts` (the skill assertion pins the previous package version)
- `tests/package.smoke.mjs`

**Scope:**

1. Bump all five package manifests and the `skills/mapbard/SKILL.md` version
   frontmatter from `0.6.0` to `0.6.1` (preserving `workspace:*` dependencies
   and `COMPILED_VERSION = 0.7.0`; do not publish to npm).
2. Add concise `0.6.1` changelog notes in each affected package summarizing the
   Wave 2.1 malformed-diagnostic fix, Wave 3.6 metadata/count-trace fixes and
   Wave 3.8 docked phone sheet and narrow-desktop rail fix.
3. Verify `tests/package.smoke.mjs` works cleanly for `0.6.1` (including
   `MAPBARD_FREEZE_PACK=1` writing `out/m3/release-0.6.1/` without overwriting
   `out/m3/release-0.6.0/`).
4. Run `pnpm -r build`, `pnpm lint`, `pnpm test` and `pnpm test:pack` (without
   `MAPBARD_FREEZE_PACK=1`; the Lead creates the final frozen tarballs after
   merge).

### 3.9B · Cohort `P7` (`pilot-v7`) harness and runtime version wiring

**Owned files:**

- `eval/harness/models.json`
- `eval/harness/MODELS.md`
- `eval/harness/inputs.mjs`
- `eval/harness/install.mjs`
- `eval/harness/vendor.mjs`
- `eval/harness/broker.mjs`
- `eval/harness/references.mjs`
- `eval/harness/qualify.mjs`
- `eval/harness/run-ablation.mjs`
- `eval/harness/run-drift.mjs` (use the same version as the originating run)
- `eval/harness/pilot-matrix.mjs`
- `eval/harness/references.test.mjs`
- `eval/harness/broker.test.mjs`
- `eval/harness/pilot-matrix.test.mjs`
- `eval/harness/qualify.test.mjs`
- `eval/harness/transport.test.mjs`

**Scope:**

1. Make `verifyRelease(dir, version = '0.6.0')` in `inputs.mjs` resolve
   `docs/m3-eval/release-<version>.sha256` and update `install.mjs`, `vendor.mjs`
   and `broker.mjs` (`runtime(version)`) so `P1`–`P6` verify `0.6.0` while `P7`
   and `confirmatory` verify `0.6.1`.
2. Add slot `P7` to `eval/harness/models.json` and document it in
   `eval/harness/MODELS.md` (same delegated transport configuration or approved
   pilot host, `transcriptBytes: 98304`, `release: '0.6.1'`,
   `referenceVersion: 'v2'`).
3. Update `references.mjs` (`referencePolicy`, `authorDocs`) so:
   - `P6` stays byte-identical on `v1` (`653684ae...`).
   - `P7` (`cohort: 'pilot-v7'`) and confirmatory `M1`–`M6` deliver the
     approved `v2` bundle (`d646c2dc...`) and record `referencesDigest`,
     `referenceSha256`, `referenceVersion: 'v2'` and `contextBytes: 98304`.
4. Extend `qualify.mjs`, `run-ablation.mjs` and `pilot-matrix.mjs` to accept
   `P7` (verifying `v2` prompt reconstruction on `P7` qualification and keeping
   T4-first dispatch order with canonical archive ordering).
5. Expand the five harness test suites to verify `P7` planning, `0.6.0` vs
   `0.6.1` release separation, `v1` vs `v2` reference pinning and untouched
   `P1`–`P6` behavior.

### 3.9C · Replacement audit tooling (`P7`), blind-pack slot support and `M1`–`M6` preflight checker

**Owned files:**

- `eval/rubric/blind-pack.mjs`
- `eval/rubric/neutrality.mjs` (include P7 in the existing leak check)
- `eval/reader-study/studies.test.mjs`
- `eval/results/replacement/summarize.mjs`
- `eval/results/replacement/summarize.test.mjs`
- `eval/results/replacement/audit-pack.mjs`
- `eval/results/replacement/audit-pack.test.mjs`
- `eval/results/replacement/lint.mjs`
- `eval/results/replacement/lint.test.mjs`
- `eval/harness/preflight-models.mjs` (new)
- `eval/harness/preflight-models.test.mjs` (new)

**Scope:**

1. Extend `blind-pack.mjs` (`select`), `summarize.mjs`, `audit-pack.mjs` and
   `lint.mjs` to support `P7` / `pilot-v7` alongside `P1`–`P6`:
   - `P7` verifies `0.6.1` release digests and `v2` prompt reconstruction in
     `summarize.mjs` and `audit-pack.mjs` (`sequence` sampling by default).
   - `lint.mjs` reads `0.6.1` lockfiles (including optional `creditsSha256`)
     without altering `P5`/`P6` audit behavior.
   - `blind-pack.mjs` accepts `P1`–`P7` for `pilot` packs and keeps `P7` IDs
     blocked from leaking into `review/index.html` (`neutrality.mjs` check).
2. Build `eval/harness/preflight-models.mjs` implementing the task-free
   `M1`–`M6` preflight contract (supporting `--dry-run` for unit tests and live
   minimal non-benchmark endpoint/attestation probes when invoked by Lead in
   Wave 3.10). Never transmit benchmark text or log secret values.
3. Expand `studies.test.mjs`, `summarize.test.mjs`, `audit-pack.test.mjs`,
   `lint.test.mjs` and add `preflight-models.test.mjs`.

## Lead integration and `0.6.1` freeze

The lead owns `eval/harness/rehearse.mjs`. Pass the requested version to
`runtime`. For the new freeze, exercise the development T3 mesh only. The
original rehearsal also stages T9, which must stay outside this wave.
Corpus integrity checks may still verify file hashes. Record each session's
as-built notes in the lead's combined handoff to keep worktrees disjoint.

1. **Merge order:** integrate `3.9A`, then `3.9B`, then `3.9C`.
2. **Freeze `0.6.1` tarballs and build isolated runtime:**
   ```sh
   pnpm -r build
   MAPBARD_FREEZE_PACK=1 pnpm test:pack
   ```
   Copy `out/m3/release-0.6.1/SHA256SUMS` to `docs/m3-eval/release-0.6.1.sha256`
   (leaving `docs/m3-eval/release-0.6.0.sha256` untouched). Install into a fresh
   external directory `RUNTIME_061`:
   ```sh
   node eval/harness/install.mjs out/m3/release-0.6.1 RUNTIME_061 0.6.1
   MAPBARD_RUNTIME=RUNTIME_061 node eval/harness/vendor.mjs 0.6.1
   MAPBARD_RUNTIME=RUNTIME_061 node eval/harness/rehearse.mjs 0.6.1
   ```
3. **Isolated `0.6.1` strict validator check (preserve historical `0.6.0` table):**
   Run `node eval/validator-bench/run.mjs --strict-diagnostics` inside an
   isolated consumer of the frozen `0.6.1` tarballs. Confirm `120/120` expected
   codes, `0` findings on clean controls and `0` malformed diagnostic payloads.
   Record the result and digest in `docs/m3-eval/3.9A.md` without overwriting
   the historical `0.6.0` `eval/validator-bench/observations.json`.
4. **Full regression checks:**
   ```sh
   pnpm -r build
   pnpm lint
   pnpm test
   pnpm exec vitest run eval/benchmarks.test.mjs
   node --test eval/harness/*.test.mjs eval/reader-study/studies.test.mjs eval/results/replacement/*.test.mjs
   ```
   Also confirm `eval/harness/preflight-models.mjs --dry-run` passes and
   archived `P6` replay/cues still verify cleanly against `release-0.6.0.sha256`.
5. **Closeout:** write `docs/m3-eval/3.9A.md` recording the `0.6.1` tarball,
   `installed.json` and `vendor.json` SHA-256 digests, isolated validator results
   and checks; add one log line to [STATUS.md](../STATUS.md).

## Done-when criteria and open gates

**Wave 3.9 closes when:**

- Owner sign-off on the `v2` brief, C1 fairness, sampling policy and `0.6.1`
  local freeze is recorded in [decisions.md](decisions.md).
- `docs/m3-eval/release-0.6.1.sha256` is committed and verified against fresh
  `out/m3/release-0.6.1/` tarballs; `install.mjs`, `vendor.mjs`, `rehearse.mjs`
  and isolated `validator-bench --strict-diagnostics` (`120/120`, `0` malformed)
  all pass on `0.6.1`.
- All workspace, benchmark-integrity, harness, rubric and replacement-audit
  tests pass with `P1`–`P6` historical checks intact.

**Still open after Wave 3.9 (handed to [Wave 3.10](wave-3.10.md)):** `P7`
neutral qualification and 25-cell pilot execution, zero-FP held-out lint
adjudication on live `P7` drafts, blind AI + human blinding inspection of live
`P7` frames, live `M1`–`M6` provider/local attestation, the `eval-protocol-v1`
tag and the 144 Hz RTX 4070 hardware timing check.
