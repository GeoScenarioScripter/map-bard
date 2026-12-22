# Wave 2.2 — Combined checks

All three sessions started from the [Wave 2.1 handoff](2.1A.md) at `21d94f3`.
The lead supplied the bundle schema in `bd122f6` after 2.2B found that the strict
writer contract had no field for optional scene scripts. Only the renderer needed
that commit before integration. The lead merged the sessions in letter order on
`codex/v4-22-foundations`, with the installed-package checks in `274378e`.

| Session              | Merged tip | What Wave 2.3 can exercise                                                                                                                               |
| -------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Core](2.2A.md)      | `2a85e52`  | Use the internal `resolveProject` in core tests to check the validated candidate, including constant positive series on zero-based scales.               |
| [Renderer](2.2B.md)  | `3432a1b`  | Test `compiledPage` and `mountSceneFeatures` with registered test factories. A failed required draw rejects idle.                                        |
| [Knowledge](2.2C.md) | `6ec9b97`  | Check `resolveViewDisplay` and `critique` against the same compiled observations. Keep exact readings, display units and source qualifications together. |

## Compatibility at 5d6ea30

Windows, 2026-12-22, Node 24.12.0, Corepack pnpm 9.15.0.
Ran the frozen offline install, recursive build, lint and `pnpm test:pack` with
cached dependencies. The clean consumer resolved both optional IIFEs, registered
each with a test player and omitted both scripts from four existing stories.
`pnpm test` passed 534 Vitest cases, three probe tests and four browser tests.

Rebuilt first-slice with `node examples/scripts/build-first-slice.mjs` and used
the CLI on copies of both Potomac themes and the MapLibre, deck and three galleries
with and without `--offline`. The 11 publications matched the Wave 2.1 file lists
and `compiled-data.js` bytes exactly. Only `player.js`, `compiled-app.js` and the
first-slice verification records changed. Core JavaScript grew from 418,548 to
419,932 bytes gzip, below the 460,800-byte limit. All tier and combined budgets passed.

Playwright Chromium 156.0.8078.4 opened first-slice and all five offline examples
under `file://` at 1440 × 900 and 390 × 844. Both Potomac variants were pinned to
`compare-2025` at 0.5. The other four used their opening state. All 12 screenshots
matched the pre-merge PNGs byte for byte with no page or console errors and zero
HTTP(S) requests. The lead inspected Atlas desktop and Night phone. The local
captures are in `out/w22-base` and `out/w22-merged` in the lead worktree.

## Next

[Wave 2.3A](../m2-v4.md#wave-23--integration) owns the shared fixtures and
integration checks. Keep the public compiler, renderer and player guards through
Stage 2. The two script registrations are stubs pending 3.1. Public use waits
for 3.2. Production V4 interaction, physical phones, hardware timings, live
providers, Linux goldens and remote CI were outside this local wave.
