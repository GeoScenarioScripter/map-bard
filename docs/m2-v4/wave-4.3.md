# V4 Wave 4.3 — Release preparation

The three sessions branched from the [reviewed player and stories](4.2A.md)
at `dc023a7`. The lead integrated their commits on `codex/v4-43-integration`
in letter order. The combined commit is `3305e72`.

| Session                       | Tip     | What to check                                                                                                     |
| ----------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| [Authoring](4.3A.md)          | 56031de | Follow the [linked views example](../../skills/mapbard/references/linked-views.md) with the two dated USGS files. |
| [Documentation](4.3B.md)      | e249227 | [Build the galleries](../../README.md#try-the-comparison-galleries) using the workspace CLI.                      |
| [Installed consumer](4.3C.md) | 43131c3 | Run [the tarball test](../../tests/package.smoke.mjs) to install all five packages in a temporary npm project.    |

## Release scope

The Changeset `comparison-charts-layouts` proposes 0.5.0
for all five packages. Package manifests remain at 0.4.0. The workspace
CLI installs authoring pack 0.5.0. Check `result.compiledVersion` and
`result.capabilities` from `mapbard --json capabilities` to distinguish
the development build from the published 0.4.0 CLI. Both use authored
and lock format 0.2.0. V4 emits compiled 0.6.0.

## Integration checks

On Windows with Node 24.12.0 and Corepack pnpm 9.15.0, the
[base commands](../m2-v4.md#base-commands) passed using a frozen offline
install, offline npm cache and a fresh first-slice output directory.
The suite passed 572 Vitest cases, four probe tests and seven Playwright
tests. The maximum idle wait across 20 comparison visits was 637.8 ms.
The separate tarball test passed with all 11 skill pages, six offline
builds and keyboard interaction on Potomac in Chromium.

The comparison gallery’s `lastCompileInputs` still referred to the story
before the Wave 4.2 edit. A successful CLI build recorded the current
story hash in `5c0a99e`. Repeating the build left the lock unchanged.

On clean copies of both Potomac projects and both V4 galleries, run
`check`, `build` and `build --offline --out offline`. Compare file paths
and SHA-256 digests with the same commands before the wave. All 140 files
across eight publications matched. Each offline verification declared
an empty network list. The known phone text warnings remained, along with
the warning for removing online providers from the offline river stories.

On a disposable comparison gallery, exchange the first two `station`
properties in `data/low.geojson` without changing feature IDs. The CLI
reported `INPUT_STALE` on `check`. Rebuilding offline then failed with
`REFERENCE_AMBIGUOUS` at the second swipe panel and identified the
`lower` feature. All 16 files of the previous publication remained intact.

The installed guide's example passed `lock`, `check` and offline build
in a fresh project for swipe, synchronized maps and small multiples.
For the latter two modes, remove `initialFraction`. Each build included
both optional view scripts and required no online hosts.

## Combined release rehearsal

In a disposable local clone of `3305e72`, run the frozen offline install,
`corepack pnpm version-packages`, the frozen install again,
`corepack pnpm -r build` and `corepack pnpm test:pack` with npm offline.
Changesets 2.29.7 consumed one entry, updated all five manifests and
changelogs and left `pnpm-lock.yaml` unchanged. The 0.5.0 tarballs
passed the six builds and Chromium test with the merged 0.5.0 guide.
No versions were applied to the integration branch.

## Handoff

[Wave 4.4](../m2-v4.md#wave-44--close) owns the final visual checks and
M2 audit. The [120 Hz repeat](4.2A.md#frame-timing) and the [nine
Ubuntu reference checks](4.2A.md#linux-references) remain open. No
change to screenshot tolerances, display settings or approval criteria.
