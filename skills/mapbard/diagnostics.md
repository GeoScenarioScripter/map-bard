# Diagnostics

`mapbard --json check` returns `{ok, command, cliVersion, diagnostics, result, truncated}`. `truncated` is true when `--limit` cut the diagnostics or a result list; raise the limit to see the rest. Each diagnostic includes a code, artifact, path, IDs when relevant, message, severity, and remedy. Errors give exit code 1; invalid CLI usage gives 2; internal failures give 3. Warnings never change the exit code unless promoted to errors. Read the specific remedy before changing authored content.

## Project and compiler errors

| Code                                               | What to inspect                                                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `INPUT_STALE`                                      | Which authored file or resource changed; then run `mapbard lock` and retry `check`                              |
| `REFERENCE_MISSING`                                | Resource, attribute, scene, layer, or feature ID spelling and registration                                      |
| `REFERENCE_AMBIGUOUS`                              | Check for duplicate scale membership, duplicate model node names or gauges projecting to the same path position |
| `ID_DUPLICATE`                                     | Two resources, scenes or layers with the same ID; `add --id` sets a unique one                                  |
| `MEASUREMENT_REQUIRED`, `MEASUREMENT_INCOMPATIBLE` | Source documentation for role, unit, level, and denominator; never guess these to satisfy the compiler          |
| `CAPABILITY_UNSUPPORTED`                           | `mapbard capabilities` and the requested technique, classification, encoding, motion, filter or control         |
| `FIELD_UNKNOWN`, `VERSION_UNSUPPORTED`             | The field name or `formatVersion` against `mapbard schema`; unknown fields and versions always fail             |
| `EXTENSION_REQUIRED`                               | Optional extension requires a supported extension declaration or removal from the authored manifest             |
| `RESOURCE_MISSING`, `ASSET_PATH_INVALID`           | Whether the referenced local file exists inside the project at its declared path                                |
| `RESOURCE_HASH_MISMATCH`, `ASSET_COLLISION`        | A source file changed after it was registered, or an output path already holds other files                      |
| `VALUE_INVALID`                                    | The reported field and its schema or source values; a missing attribution placeholder also blocks build         |

## Models and particles

- `ASSET_LICENSE_MISSING` requires a verified licence. The CLI accepts `CC0-1.0` only. Supply a real credit and HTTP(S) source URL. If the licence differs, choose another asset or depiction. Never relabel it.
- `ASSET_BUDGET_EXCEEDED` identifies the asset or scene. Simplify meshes, downsample textures or reduce visible instances. The engine warns or fails **above** the following thresholds.

| Measure                                    |   Warning |     Error |
| ------------------------------------------ | --------: | --------: |
| GLB file                                   |     2 MiB |     8 MiB |
| Triangles per instance                     |    50,000 |   250,000 |
| Longest texture side                       |  2,048 px |  4,096 px |
| Embedded bytes across referenced model IDs |     8 MiB |    16 MiB |
| Drawn triangles in one scene               | 1,000,000 | 4,000,000 |

- `MEASUREMENT_REQUIRED` reports skipped points with missing model dimensions. It blocks a layer with no complete instances. `MEASUREMENT_INCOMPATIBLE` calls for checking numeric ratio declarations, metre units for parts, or matching paths, spacing, units and reach boundaries for linked particle layers.
- `VALUE_INVALID` can warn about empty stretches. A negative particle reading, missing reading in a compared reach or nonpositive model length is an error. Preserve gaps and check the source before editing values.
- `BUDGET_EXCEEDED` blocks a story above 50,000 particle slots. Increase `spacingAtMaxPx` across linked layers or shorten the path. This is separate from publication size warnings.
- `CAPABILITY_UNSUPPORTED` can flag a globe projection, unsupported GLB content, a particle filter, stagger or a phase track on a static model. See [particles](references/flow-particles.md), [models](references/model.md) and [motion](motion.md).

<!-- mapbard:begin evidence -->

## Numerical claims

See [evidence bindings](references/evidence-bindings.md) for stale calculations, unresolved fields, unsupported measurements and literal numbers. `check --mode evidence-only` includes calculation and number checks.

<!-- mapbard:end evidence -->

<!-- mapbard:begin static -->

## Static critic (`check` and `build`)

`check --mode static` includes evidence and cartographic checks. For 0.3.0 scenes, describe the intended relationship, process or mechanism in `scenario`. Use `mapbard schema story.json` for fields. `DENOMINATOR_ARITHMETIC_MISMATCH` blocks publication. Verify that the polygon rate equals numerator divided by positive denominator times multiplier for the same feature, with documented units. Address each warning or document why the presentation remains sound.

- `NARRATIVE_COMPARISON_UNENCODED` or `RELATIONSHIP_UNENCODED` calls for comparison views, shared scales or evidence matching the stated relationship.
- For `PROCESS_EVIDENCE_INSUFFICIENT`, verify timestamps and coverage or label the motion illustrative. For `QUALIFICATION_OMITTED`, retain limits and avoid causal claims based on observational data.
- For `RANK_UNCERTAINTY_OVERLAP`, report the plausible range. For `AGENCY_CONTROLS_MISSING`, match reader agency to working controls. For `SPATIAL_EXTENT_DISCONNECTED`, check the scene camera, filters and feature locations.

| Code                       | Meaning and remedy                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TEXT_RAW_IDENTIFIER`      | Reader-facing text shows an internal ID such as `daily_mean_discharge`. Write it as words, or give the resource, attribute or scale a `label` or `name`     |
| `TEXT_UNIT_UNFORMATTED`    | Text shows a caret unit such as `ft^3/s`. Write the formatted unit the remedy gives (ft³/s)                                                                 |
| `ENCODING_CONTRAST_HIDDEN` | Features the narration compares, or values that change between compared scenes, share one colour class. Use breaks that separate them, or graduated symbols |
| `SCALE_INCONSISTENT`       | One attribute is drawn on different scales in different scenes. Add a shared scale with those layers as members                                             |
| `PALETTE_CONTRAST_LOW`     | A mark colour is below 3:1 against the basemap land or water colour. Use darker (or, on a dark theme, lighter) colours                                      |
| `TEXT_OVERFLOW_LIKELY`     | Narration would scroll inside the phone sheet. Tighten it or split the scene, keeping every value, date and qualification                                   |
| `DEPTH_UNSEEN`             | A height encoding has no pitched camera state. Pitch the camera or choose the size form for a flat view                                                     |
| `PARTICLE_SATURATION`      | Dots may merge at the widest zoom. Increase `spacingAtMaxPx` for the full comparison.                                                                       |
| `PARTICLE_PATH_DETAIL`     | Above zoom 11 verify the line against the basemap or use more detailed geometry.                                                                            |
| `ENCODING_AREA_DISTORTED`  | Web Mercator hexbin ground areas vary by over 10% across the latitude span. Narrow the region or split it into scenes                                       |

<!-- mapbard:end static -->

## Linked views and chapters

Use the reported scene and layer IDs to trace the [view](references/linked-views.md) back to each source.

- `REFERENCE_MISSING` can mean an unpaired feature, missing chart label, or absent opening chapter. Check all feature IDs across series and any explicit label keys. `ID_DUPLICATE` can flag a repeated panel, layer reference, row or reserved title capture ID.
- For `REFERENCE_AMBIGUOUS`, verify one common identifier attribute and matching locations. Check for repeated sources, unassigned thematic layers or chart layers out of panel order.
- Check every size-scale member. For `MEASUREMENT_INCOMPATIBLE` compare attribute names, levels, units and denominators.
- For `VALUE_INVALID` check for missing or negative magnitudes, conflicting row names or period labels, or chapter markers in another layout.
- For `CAPABILITY_UNSUPPORTED` check the camera, layers, filters and controls. Synchronized maps and small multiples also need local flat context without anchored annotations or media.

<!-- mapbard:begin visual -->

## Visual checks (`check --visual`)

`check` defaults to `--mode full`. Only full mode allows `--visual`. `mapbard audit --visual --json` also runs the offline check and records `passed`, `failed` or `not-run` in `result.visual`. Check `ok` and `diagnostics` even if the project could not compile. Each bound scene adds an `evidence` frame at midpoint per viewport. Verify dialog containment, Escape dismissal and focus return.

`mapbard check --visual [--network offline|stub|live|unavailable] [--update] [--frames] [--fail-on-warnings]` runs `check`, builds into `.mapbard-visual/build/` (offline by default) and opens the story in headless Chromium. It captures each scene at p = 0, 0.5 and 1 at desktop (1440 × 900) and phone (390 × 844) sizes and samples every 0.05 along each moving camera track. The result counts captures, sweep samples, findings by phase, errors and warnings; `report.json` and `contact-sheet.png` land in `.mapbard-visual/captures/`. Captures leave authored files and the lockfile unchanged.

Check chapter `title` frames. At scene midpoint, swipe captures cover 0%, 50% and 100% using the ordinary frame when it already shows that fraction. A separate `selected` frame pins the first chart row, with swipe at 50% where applicable. Review periods, visible symbols, selection, attribution and the shared legend. Test other rows and scrolling in preview, especially after `TEXT_OVERFLOW_LIKELY`. Save the report and contact sheet before switching network modes.

| Code                     | Meaning and remedy                                                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VISUAL_OCCLUSION`       | A target, symbol or callout is under a panel or control, off screen, or overlapping another callout. At rest it is an error: move the scene camera or pick a layout that reserves less. In flight, symbols and targets passing under panels warn: raise the flight's zoom or pitch, shorten it, or fade the layer |
| `VISUAL_RUNTIME`         | A console or page error, an offline request, a missing basemap notice, a blank map with every tile host down, or a map that never went idle. Open the build in a browser and fix the reported cause; a blank map needs local context layers                                                                       |
| `VISUAL_GOLDEN_MISMATCH` | Offline captures differ from the project's `goldens/` beyond the tolerance. Open the diff image; if the change is intended, run `check --visual --update` and commit `goldens/`. Goldens from another OS give one warning that never gates                                                                        |
| `VISUAL_BROWSER_MISSING` | No headless Chromium. Install Google Chrome, run `npx playwright install chromium`, or set `MAPBARD_CHROME_PATH`. `mapbard capabilities` reports whether visual checks can run                                                                                                                                    |
| `BUDGET_EXCEEDED`        | JavaScript size warning from `build` or `check --visual`. The gzip limits are 450 KiB for core, 400 KiB each for deck.gl, comparison and charts, 15 KiB for the evidence script, 200 KiB for three.js and 1,200 KiB for core with all tiers. `compiled-models.js` counts as data.                                 |

The contact sheet is advisory: look at it for crowded scenes, unreadable legends and weak framing that geometry checks cannot see, but act on diagnostics, not on taste. Run one `check --visual` at a time; parallel runs can make the map miss its idle timeout.

`CAPABILITY_UNSUPPORTED` also covers deck layers with terrain/globe, incompatible motion properties and techniques not yet implemented. `MEASUREMENT_REQUIRED`/`MEASUREMENT_INCOMPATIBLE` cover non-ratio or negative height/width values, missing extrusion denominators and incompatible comparison units. `REFERENCE_MISSING` covers joins and transition references; `VALUE_INVALID` covers malformed trip times, and invalid OD geometry; `SCALE_INCONSISTENT` also covers before values outside the shared scale. Follow the diagnostic's exact path and remedy rather than changing units or IDs just to pass validation.

An offline build that removes an online basemap or terrain reports `CAPABILITY_UNSUPPORTED` as a warning. Keep local context visible. A live idle timeout remains a failed sample even if the screenshot looks complete; check tile availability and playback independently. Offline success does not establish terrain contact or live performance.

After fixing an authored file, refresh the lock and check again. A successful `check` validates the project and compiler inputs; `check --visual` confirms the layout; inspect a preview to confirm the page actually communicates the intended claim.

<!-- mapbard:end visual -->
