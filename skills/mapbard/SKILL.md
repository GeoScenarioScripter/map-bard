---
name: mapbard
description: Author and verify a MapBard map story from local geographic data with the mapbard CLI, including comparison maps, linked charts, flow particles and local GLB models.
version: 0.6.0
---

# MapBard authoring

Use the CLI to register sources, validate the authored files, and publish the story. It does not call a model. The project root contains `mapbard.json` and `story.json`; the CLI owns `mapbard.lock.json` and generated output.

1. Run `mapbard --json capabilities` and check `result.compiledVersion` (0.7.0), `versions.formats`, the available techniques and `techniqueBackends` before designing scenes. Check the IDs for comparison, charts, motion, layout and 3D features you plan to use.
2. Run `mapbard init <project-dir> --format 0.3.0` for a new project. Omitting `--format` starts a compatible 0.2.0 project. For later commands, work inside that directory or put the global `--project <project-dir>` before the command. For example, `mapbard --project <project-dir> add <file.geojson> --attribution "Source name"`.
3. Register local files with `add`. For a GLB, follow [model registration](references/model.md) to verify the licence, credit and named parts. Run `inspect [resourceId]` on the data sources. Check geometry, extent, unique feature IDs, missing values, and attribute distributions before choosing a depiction. `add` drafts attribute declarations; confirm roles, levels, units, observation dates, and source credit against the source material.
4. Edit `mapbard.json` and `story.json` for the intent, sources, scenes, and visual bindings. Keep IDs and references consistent. Read [format](format.md) for a minimal scene and field names, [techniques](techniques.md) when choosing a layer (including [gauge-driven particles](references/flow-particles.md) and [physical models](references/model.md)), [linked views](references/linked-views.md) to compare matched observations with swipe, synchronized maps, small multiples or charts, [layout](layout.md) for split, chapter, theme, colour, size and callouts, [motion](motion.md) before adding camera moves or tracks, and [data honesty](data-honesty.md) before writing claims.
5. Use `check --mode schema-only` only for structural and reference checks during compilation.
6. After editing authored files, run `mapbard lock`, then `mapbard check`. Fix every error by its code and remedy; see [diagnostics](diagnostics.md). `check` intentionally reports lock drift, while `build` refreshes the lock itself. Use `--json` for machine-readable diagnostics and `--limit <n>` for bounded output.
<!-- mapbard:begin evidence -->

For numerical claims in 0.3.0, follow [evidence bindings](references/evidence-bindings.md). Bind figures, run `mapbard lock`, then inspect each calculation with `mapbard --json explain <id>`.

<!-- mapbard:end evidence -->

<!-- mapbard:begin static -->

Resolve [static critic findings](diagnostics.md) before publishing. `mapbard audit --json` reports binding coverage and diagnostics. Review every warning in context.

<!-- mapbard:end static -->

<!-- mapbard:begin visual -->

Run `mapbard check --visual` when the story has bound measurements, comparisons, charts, chapters, motion, models, callouts or several scenes (it needs a headless Chromium; see `capabilities`). Fix every error; in-flight symbol warnings can stay when the scene still reads, but say so. Look at `.mapbard-visual/captures/contact-sheet.png` as advisory evidence of crowding and framing. If the project keeps `goldens/`, an intended visual change needs `check --visual --update` and the new goldens committed.

<!-- mapbard:end visual -->

Run `mapbard preview` and inspect the actual page, scene changes, legends, labels, and attribution. Test linked views with keyboard and touch. Test pause, resume and reduced motion on animated stories. Check terrain alignment in a live preview when it matters. If the project has errors, the preview page shows them and reloads once a saved fix builds. Use [cartography](cartography.md) for visual review. Then run `mapbard build --out out`. Inspect `out/verification.json` for required network hosts. Use `--offline` when the story must make no network requests; verify that local geographic context and local media still communicate the claim.

Do not hand-edit the lockfile, hashes, or published files. Do not invent observations, units, denominators, credits, or geographic context. If source evidence is insufficient, narrow the claim or report the gap.
