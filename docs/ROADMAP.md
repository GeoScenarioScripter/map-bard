# MapBard — Product Roadmap

Updated 2026-12-26. Current state lives in [STATUS.md](STATUS.md).
M1 and M2 are complete. This roadmap covers the MapBard package.
The [community platform](community-hub.md) lives in the independent
`mapbard-hub` repository and has its own release cycle.
[M3](#m3--evidence-bound-narration-summary) remains open. Paper evaluation
can resume separately.
The [V4 execution plan](m2-v4.md) covers
swipe, synchronized maps, small multiples, linked charts, split and chapter.
[Wave 4.4](m2-v4/4.4A.md#final-ci) closed M2 on 2026-12-23 after all 12 jobs
passed on `e4e4c0f`. Both variants scored 88/100 and the 144 Hz timing check
passed. The [catalog audit](m2-v4/4.4A.md#m2-catalog-audit)
separates remaining visual work from [M3 bindings](m2-v4/4.4A.md#m3-handoff).
The [M2 index](m2-visual.md) records the earlier slices. V1 closed on 2026-10-23. V2 closed on 2026-11-09 (86/100
for both Potomac variants, all eight CI jobs passing). V3's three spikes
are complete. The owner [approved the decisions](m2-v3.md#owner-review).
The [Stage 2 foundation](m2-v3/stage-2.md#wave-22-as-built) passed locally.
[Stage 3 techniques](m2-v3.md#stage-3--techniques) and gallery are
complete locally. The owner accepted the [60 Hz result](m2-v3/stage-3.md#hardware-timings)
and approved the credited turbine data on 2026-12-19.
[Stage 4](m2-v3/stage-4.md) has passed local story, screenshot and
timing checks. The owner [accepted both Potomac variants](m2-scoring.md)
at 88/100. [Wave 4.3](m2-v3/stage-4.md#wave-43-integration) passed locally.
V3 closed after all ten [CI jobs](m2-v3/stage-4.md#remote-ci) passed.
The [0.4.0 release](m2-v3/stage-4.md#npm-release) combines V2 and V3 across
all five packages. The visual
direction is [the visual engine plan](visual-engine.md). Earlier stage/wave/gate
plans are archived in [archive/2026-10-20-process-reset/](archive/2026-10-20-process-reset/README.md).

## What MapBard is

**Cinematic map stories where every number is traceable, authored with your own
coding agent.**

A creator brings geographic data, photos or video, and an intent. Their coding
agent (Claude Code, Codex, …) drives the `mapbard` CLI to inspect the data,
write the story, preview it live, fix diagnostics and publish a static site. The
published story should look like it came from a newsroom graphics desk: real
basemaps, terrain, 3D and motion. Every figure in it is bound to the data that
produced it.

Product comes first. The research thread (a paper on geographic narrative
representation) is planned in [experiment-readiness.md](experiment-readiness.md)
without holding back product development. The fixtures, diagnostics and
reproducible builds we keep producing are its evaluation material.

### Who it serves first

Data journalists, researchers, analysts and educators who have their
own data and use a coding agent. A human can still author directly, because the project
is plain files and the CLI is human-friendly.

### Positioning

| Alternative                           | What they do well           | What MapBard does differently                                                    |
| ------------------------------------- | --------------------------- | -------------------------------------------------------------------------------- |
| ArcGIS StoryMaps, Mapbox storytelling | Polished editors/templates  | Agent-native CLI, plain-file projects, no account, open-source stack             |
| Flourish, Datawrapper                 | Fast charts and simple maps | Cinematic 3D/terrain/motion and full geographic stories                          |
| Hand-built scrollytelling (newsroom)  | Unlimited visual ceiling    | Comparable visual quality in hours, with checked encodings and traceable numbers |

## Principles

1. **A project is a folder of plain files.** Agents and humans edit the same
   authored files. The CLI owns derived state (lockfile, hashes, profiles), so
   nobody hand-edits a digest.
2. **Deterministic engine, no model required.** Agents propose content and
   design. The engine validates, compiles and renders it. Generated HTML/JS is
   never canonical.
3. **Every number is traceable.** Narrated figures come from data bindings or
   computed results, and the linter flags literal numbers that disagree with the
   data (M3).
4. **Spectacle serves the claim.** 3D, motion and effects are welcome, but the
   critic flags dishonest encodings: unnormalized extrusions, truncated scales,
   classes that hide the story's own contrast, and occluded targets.
5. **Capabilities are real or diagnosed.** Every catalog technique compiles,
   plays and has a screenshot test. Unsupported requests get an actionable
   diagnostic, never a silent substitution.
6. **Open source only.** Runtime and build dependencies must be MIT, BSD, ISC
   or Apache-2.0 (fonts may be OFL). No proprietary SDKs. No service that needs
   an API key is required.
7. **Online by choice, offline by option.** Free keyless tile providers supply
   basemaps and terrain, declared as network requirements. `build --offline`
   produces a self-contained story with local context layers.
8. **Screenshots are tests.** Visual changes ship with headless-browser
   screenshots and checks, not only unit tests.

## Milestones

Each milestone has one short plan document, written when it becomes active.
Work proceeds in small, committed increments; a milestone closes when its
acceptance list passes and STATUS.md says so. Since V3 (owner direction,
2026-11-09), detailed plans use **stages → waves → sessions**: stages run in
order, each stage holds waves that run in order, and each wave holds sessions
that subagents run in parallel in separate worktrees. There are no gates
beyond each stage's done-when list and the named owner checkpoints. See
[m2-v3.md](m2-v3.md#how-this-plan-is-organised-stages-waves-sessions).

| #      | Milestone                               | Outcome                                                                                                                                                                                                                                                                         | Status              |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **M1** | CLI and foundation                      | `mapbard` CLI and agent skill pack, format 0.2 with a CLI-managed lockfile, live preview, free online basemaps, legacy code retired, published to npm as `mapbard`. [Plan](m1-cli.md)                                                                                           | **Complete**        |
| **M2** | Visual engine                           | Multi-tier renderer (MapLibre + deck.gl + three.js), cinematic camera/scroll motion, technique catalog v1, layouts/themes, visual QA. [Design](visual-engine.md), [plan](m2-visual.md)                                                                                          | **Complete**        |
| **M3** | Evidence-bound narration                | Computed results, `{{bindings}}` in narration/annotations/legends, number linter, evidence popovers, staleness on data change. Product closes with `0.6.2` npm release + 144 Hz check; paper evaluation tracks separately in [experiment-readiness.md](experiment-readiness.md) | Hardening (`0.6.2`) |
| **M4** | Showcase, CSV & mobile readiness        | First-class CSV layer compilation, World Atlas owner rubric (`≥ 85/100`) & reusable skill recipes, compact phone chart+notes pattern, CC0 `builtin:` asset pack, physical-phone GPU check                                                                                       | Planned             |
| **M5** | Local workbench                         | Browser workbench over `mapbard preview` with optimistic revision/hash locking, localhost CSRF/Origin guards, padded camera-to-keyframe capture, and live evidence inspector (`explain`/`audit`)                                                                                | Planned             |
| **M6** | Built-in agent                          | One LLM + system prompt + dynamically loaded skills + CLI `--json` harness with multimodal visual-QA feedback (`contact-sheet.png` + `report.json`), Chromium preflight, and resilient transport/cancellation handling                                                          | Outline             |
| **M7** | Community center (historical reference) | [Independent platform plan](community-hub.md). No hosted application or delivery dependency in this repository.                                                                                                                                                                 | Separate            |

Use the [M3 handoff](m2-v4/4.4A.md#m3-handoff) when planning changes to
shared schemas, compiled versions and player entry points.

### M3 — Evidence-bound narration (summary)

See the [execution plan](experiment-readiness.md), [Wave 3.11 hardening plan](m3-eval/wave-3.11.md), [working example](../examples/projects/potomac-evidence)
and [hand-checked oracle](../fixtures/potomac-change/method-case.json).

- **Product closeout (`0.6.2`, decoupled from paper evaluation):** Complete the deferred 144 Hz RTX 4070 timing verification on the hardened `0.6.2` build (fixing `three.js` terrain refinement stalls, `Escape` popover/chart collisions, `lintNumbers()` rounding & evasion boundaries, prototype-safe loaders, and `callout-placement` allocation overhead), verify three-OS + Linux visual CI, and publish all five `0.6.2` packages to npm. Paper evaluation continues independently under [Wave 3.11](m3-eval/wave-3.11.md).
- A small typed operation set: value lookup, signed change, percent change,
  ratio, rank, aggregate (count/sum/mean/min/max) by group and trend. Results are
  stored in the lockfile with input hashes.
- Define calculations in `story.json` and bind their IDs in titles, narration,
  annotations and legends. Examples include `{{bind:point-of-rocks-change}}`
  and `{{bind:point-of-rocks-percent|precision=1}}`.
- The number linter warns on literal measurements matching a result within
  display precision and blocks unsupported measurements. Use
  `mapbard explain point-of-rocks-change` to read the trace.
- Reader evidence popovers: clicking a bound number shows its source, operation,
  inputs and qualifications. Offline-capable, no analysis runtime in the page.
- Staleness: a changed source hash, declaration or operation invalidates
  results, and `check` blocks publishing stale bound claims.
- An insufficient-evidence diagnostic (two snapshots requested as a "trend")
  reports what is supported instead of inventing a conclusion.

### M4 — Showcase, CSV & mobile readiness (summary)

Stories are the product's marketing and its hardest test. Each flagship story
must score **≥ 85/100** on the [visual rubric](visual-engine.md#quality-bar),
as judged by the product owner, and pass the visual QA pipeline. Each one adds a
recipe (a scene pattern plus a skill reference) that agents can reuse.
Start from the ten [World atlas projects](../examples/atlas/README.md).
Keep standalone publication and the offline example gallery available
without an account. The separate hub can feature cleared works. Its web
design, launch schedule and acceptance review belong to the platform.

M4 product hardening items carried from the 2026-12-27 audit:

- **First-class CSV layer compilation:** Compile geocoded CSV resources directly to derived GeoJSON with input hashes (and allow non-rendered evidence-only CSV tables without failing `compileProject`), eliminating the current CSV authoring trap.
- **Bindable expressiveness & evidence polish:** Support binding `ambiguousRankRange` bounds (`rankMin`/`rankMax`), grouped aggregate entries, and story/chapter titles; add declared rounding tolerance or lock-time ratio derivation for `DENOMINATOR_ARITHMETIC_MISMATCH`; minify core/feature player bundles to reclaim ~12–15 KiB gzip headroom; strip internal evaluation markers during `mapbard skill install`.
- **Phone sheet & visual catalog closure:** Add a compact/collapsible chart+notes pattern so flagship comparison stories pass with zero `TEXT_OVERFLOW_LIKELY` warnings at 390 × 844; add Linux goldens for `categorical`, `choropleth`, `overlay-cards`, and multi-surface evidence popovers; ship a starter CC0 `builtin:` asset pack; verify real-device GPU/touch frame rates on iOS and Android for at least two flagship stories.

### M5–M6 (plans)

- **M5 workbench:** a local browser app talking to `mapbard preview`'s server.
  It edits the same files with **optimistic revision/hash locking** against `mapbard.lock.json` so humans and coding agents never clobber edits, enforces **localhost `Host`/`Origin`/CSRF protection** on write endpoints, bridges MapLibre's live camera (`center`/`zoom`/`pitch`/`bearing`) into `story.json` keyframes while respecting layout padding, and provides a live evidence inspector over `explain` and `audit` JSON envelopes. No editor-private document model.
- **M6 built-in agent:** settled architecture of one LLM, a stable system
  prompt, dynamically loaded skills and a purpose-built harness. No LangGraph-style
  framework or specialized-agent team. Must include: (a) a structured CLI `--json` tool contract with explicit pagination/unbounded `--limit` handling for `inspect`/`explain`, (b) a multimodal visual QA repair loop inspecting `.mapbard-visual/captures/contact-sheet.png` + `report.json` under bounded turn budgets, (c) Chromium preflight and graceful degradation when `VISUAL_BROWSER_MISSING`, and (d) transport retry, process-tree cancellation cleanup, and usage/latency telemetry hardened from Wave 3.10. The retired DashScope planner is not reused. The provider choice is made when M6 starts.

### M7 — Independent platform

The former M7 hosting proposal moved to the [Hub repository](community-hub.md).
Keep the identifier for existing references. The platform consumes released
packages. The CLI, project formats and player remain independent of hub
identity, asset hosting, analytics and availability. Future general-purpose
interoperability changes get separate package proposals.

## Deferred

General raster analytics, unrestricted generated code execution, branching
story trees, real-time collaboration, multiple built-in LLM providers, and
pricing and payments. Defer full [paper evaluation](experiment-readiness.md).
The independent Hub owns records for feedback, corrections and reuse.
Community activity stays separate from the research protocol.
