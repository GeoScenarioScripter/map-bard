# V4 Wave 4.1 — Potomac integration

Both sessions started from `037cd1e` on 2026-12-22. The lead integrated
[the two stories](4.1A.md) through `0278c42` and [the station checks](4.1B.md)
through `a7fc3b9` in that order on `codex/v4-41-integration`. The owner
requested the story wave while Windows reported 60 Hz. The [Stage 3 timing
result](wave-3.3.md#hardware-measurements) remains open. The 16.7 ms p99
target and the 120 Hz reference setup are unchanged.

## Integration changes

Shared suite changes landed in `3ffb31c` and the keyboard fix in `32fc6bd`.
Removing the inspection scene and its scale from each parsed story reproduced
the entire corresponding `037cd1e` story, including all earlier motion tracks.

- The normal runner includes the new station tests. The core join fixture now
  uses the declared station names. The CLI maps a finding for `limits` to
  scene index 3. The installed-package test requires the comparison, chart
  and three.js scripts for Potomac.
- The [browser test](../../tests/browser.smoke.mjs) opens the authored
  comparison from both directions. It checks the text and rendered bar
  lengths for all six observations against the GeoJSON. Clicking the reading
  for the hidden date must select the right source and place one ring within
  1 CSS px of the matching gauge on the visible date. The pointer moves off
  the chart before navigating to avoid triggering a fresh hover on return.
- Chrome drew the default rectangular focus outline over a date badge at
  Home and End. The grip retains its own focus ring. The [interaction
  test](../../tests/v4.smoke.mjs) checks the grip and the full hit area.

## Reproduction

The recursive build, lint, package smoke and first-slice build passed. The
full test run passed 572 Vitest cases, four probe tests and seven Playwright
tests. The V4 interaction test completed 20 mount cycles with a maximum
idle wait of 644.3 ms.

Use Node 24.12.0 and Corepack pnpm 9.15.0. Run the [base commands](../m2-v4.md#base-commands)
from the integration worktree. The local install used `--offline --frozen-lockfile`.
Use a fresh first-slice directory. For both Potomac paths, check and build online and
offline. To reproduce the three local network sweeps, use the CLI's `captureStory`
and `writeContactSheet` with `launchBrowser(process.env, [])` and the installed
Chrome path in `MAPBARD_CHROME_PATH`. Pass the offline build for `offline` and
the online build for `stub` and `unavailable`. Use a separate output directory
for each run.

## Browser evidence

Windows, installed Chrome 159.0.8154.110 via Playwright, 1440 × 900 and
390 × 844. The phone viewport used the same computer. On disposable
project copies, the CLI's `captureStory` with Chrome's default GPU path
produced the following results **per theme**. Local reports and contact
sheets are in `out/w41/<project>-<mode>/`.

| Network     | Captures | Flight samples | Findings | Distinct remote URLs attempted |
| ----------- | -------: | -------------: | -------: | -----------------------------: |
| Offline     |       36 |            134 |        0 |                              0 |
| Stub        |       36 |            134 |        0 |                            115 |
| Unavailable |       36 |            134 |        0 |                              2 |

These sweeps used the authored scenes from `86053a3` before the keyboard
outline fix. The capture positions do not focus the divider. After the fix
the lead rebuilt both projects online and offline and rechecked the focused
endpoints, returning from Little Falls and pinning Point of Rocks with touch
and keyboard outside capture mode. The phone chart triggers
`TEXT_OVERFLOW_LIKELY`. All six readings fit before scrolling in both themes.
Scrolling within the card reveals both source qualifications. Both offline
stories opened without remote requests or console errors.

After the rebuild, live midpoint checks for the new scene reached idle
in both themes at both viewport sizes. The four pages requested only
`tiles.openfreemap.org` and `tiles.mapterhorn.com`, with no fallback
notice or page errors. The screenshots are in `out/w41/*-live.png`.

Both online builds report 421,227 gzip bytes for the core and 604,754
including optional scripts. All script budgets pass. The [next review](../m2-v4.md#wave-42--visual-and-owner-review)
owns the Linux goldens, full live sweeps, CI matrix and owner scores.
No release, push, physical phone test or refresh-rate change in this wave.
