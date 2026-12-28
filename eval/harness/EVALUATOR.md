# External publication measurements

Use the verified Docker runtime described in [3.1A](../../docs/m3-eval/3.1A.md).
Pass **only** a static publication root as the first argument. Keep reports, frames,
decisions and revisions elsewhere. Run from the repository root.

```sh
node eval/harness/evaluate-outcome.mjs SITE eval/benchmarks/T1-potomac --screens FRAMES > report.json
python -B eval/audit.py --changes > changes.json
node eval/harness/evaluate-outcome.mjs REBUILT_SITE eval/benchmarks/T1-potomac --changes changes.json > revised.json
node eval/harness/evaluate-outcome.mjs report.json eval/benchmarks/T1-potomac --decisions decisions.json > reviewed.json
```

Each invocation verifies the [173-file corpus](../benchmarks/MANIFEST.sha256). The browser worker sees
the publication alone. A host-side scorer joins the visible evidence to external
keys. Keep the JSON private, including all numeric keys. PNG files are indexed
by capture and need debranding by the review toolkit. A zero exit means the
measurement finished. Inspect `boot`, `offline`, all interaction failures and
captures before accepting any publication. A missing publication is a build
failure and should be counted upstream. A worker crash or timeout is a harness
fault requiring investigation.

## Browser procedure

Use fresh Chromium contexts for file and loopback HTTP boots on desktop
(1440 × 900) and emulated phone (390 × 844). Service workers are disabled.
Intercept external requests and sockets. Full interaction sampling uses the
file boot. Each capture records the URL protocol as `file:` or `http:`.
Inspect both protocols independently for visible content. The HTTP run takes
a rest capture at each viewport. Inspect the top, sixths of the scroll range, large section centers
and the end. Exercise visible sliders and keyboard pan regions, chart toggle
buttons with SVG, details and evidence controls. Record visible word ranges,
their surfaces, geometry collisions, horizontal clipping, canvas coverage and
optionally lossless screenshots. Upper bounds are 48 stops and 80 controls per
viewport. Worker output is bounded by the shared 100 MiB transport.

- A collision candidate is text covered at its center or two blocks sharing
  over 20% of the smaller word box. Counts include repeated views. Check
  screenshots for intentional overlays and adjacent text fragments.
- Drawn share is the fraction of sampled exposed canvas pixels differing from
  the modal RGB color at 5 bits per channel on a 12 CSS-pixel grid. It is
  null without exposed samples. SVG layers above a flat canvas can produce
  zero even in a working map. Inspect multi-panel content in the screenshots.
- In dedicated hardware checks only, run with `--trusted-local --hardware`
  and `MAPBARD_CHROME_PATH` on a clean isolated offline host after reviewing
  the publication. This explicitly bypasses Docker. Keep the actual OS display
  rate and adapter with the report. Use no concurrent probes or tests.
  Discard 60 warmup intervals, measure 240 animation intervals for blank and
  full scroll, use nearest-rank p99, subtract blank from scroll for net cost.
  Eligibility requires a matching non-software WebGL renderer, at least 120 Hz
  inferred from the blank median, positive scroll distance and clean boot.
  Apply 16.7 ms to the **raw** p99. No claim about RTX 4070 performance follows
  from another machine.

## Screening and adjudication

Treat the numeric results as candidate readings. Review the original frames,
`unmatchedNumbers`, other claims in matched sentences, units and qualifications.
A subject and compatible local wording are required. Compare to half a displayed
unit at the shown decimal precision and preserve signs. Flag disagreeing,
negated or ambiguous readings for review. A missing match is `unobserved`.
No automatic claim of accuracy follows from silence. Check T2 count intervals
or estimate ± 90% margin separately from rank, T7 positive map loss against
negative annual balance separately from signed trend and endpoint, T8 ward,
grid and authority distinctions, and T9 section freight separately from lock
dimensions. For T10 distinguish elevation and prominence, for T11 separate
closed surfaces from the count and maximum, and for T12 check the country
and baseline year of each percent change. For T13 distinguish a July maximum
from the signed endpoint change and retain the observed zero at Yuma.
`drift` lists every audited affected ID. Only an original reading
distinguishable at displayed precision from the revised value is marked stale.
Record stale build diagnostics separately.

Each qualitative trap starts pending. Task-related visible lines are indexed
as `trapEvidence`. Adjudicate qualification retention manually for each
required caveat in the task and source notes, recording a visible citation
and rationale for retained, missing and ambiguous cases outside the author
workspace. Do not award credit merely because a cue occurs. Judge each criterion from the captured publication, keeping
the original report. Supply a JSON array of decisions with `kind` (`claim` or
`trap`), `id`, zero-based `capture`, nonempty `reason` and `status`. For
traps use `avoided`, `triggered` or `review`. For claims use `supported`,
`contradicted`, `unobserved`, `review` or `stale` for a revised claim.
Use `--decisions` with the **original report** to replay the same captures.
Repeat `--changes` for a revised report. Preserve the original status and
reviewer provenance. Do not convert pending decisions to successes, report
automatic HER/EOR or infer human judgments. Inspect canvas-only labels,
nonstandard widgets, nested scrollers, animation timing, modal clipping,
partial text and multiple assertions by hand. This procedure does not OCR
pixels or infer causal meaning.

Run `node --test eval/harness/outcome.test.mjs` with local Chrome selected for
the trusted synthetic smoke. This test attempts a fetch intercepted in
Playwright and verifies a blocked request without contacting any server.
