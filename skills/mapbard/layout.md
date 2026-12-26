# Layout, theme and annotation

## Layout templates

Set `layout` in `mapbard.json`. At widths of 640 CSS pixels or less, `sidecar`, `split` and `chapter` data scenes use a full-width sheet docked to the bottom edge. Chapter titles retain their own full screen. `overlay-cards` and `full-bleed` use an inset card above the bottom edge. The camera keeps features in the free map area beside or above the story panels.

| Layout          | Desktop                                                         | Use when                                                            |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------- |
| `sidecar`       | A 440 px story column on the left; the map fills the rest       | The default; long narration, media, several scenes                  |
| `overlay-cards` | 400 px cards float over the map on the left                     | Short narration and a map that should feel continuous               |
| `full-bleed`    | A caption at the bottom (a third of the screen); map everywhere | Few words per scene and wide subjects; the map is most of the story |
| `split`         | Story on the left half, map on the right                        | A wide chart needs space beside the map                             |
| `chapter`       | A title stop before each act, with sidecar data scenes          | Readers need an introduction to a group of scenes                   |

`split` divides the page. To show two maps inside the map area, add a [synchronized comparison](references/linked-views.md). Check that each pane still fits the subject just above the phone breakpoint.

For `chapter`, put `"chapter": {"title": "Potomac gauges"}` on the first scene in `story.json` and on each later scene that begins an act. Keep each scene's own title and map. Reserve `chapter:<sceneId>` for title captures. Remove the markers when changing layouts.

Legends, media and map controls sit in a rail on the right on most desktops, and across the top for split and phones. Keep phone narration short. Check whether narration or chart content scrolls inside the phone sheet. Tighten the words or split the scene; never drop a value, date or qualification to fit.

## Themes

Set `theme.preset` to one of `editorial-light` (the default; Source Serif 4 headings, Inter body), `night` (dark, Inter), `atlas` (warm paper, Source Serif 4) or `newsroom` (white, Inter headings, Source Serif 4 body). Override single tokens with `theme.colors`, `theme.ramps`, `theme.palette`, `displayFont` and `bodyFont`. Inter and Source Serif 4 (OFL) are bundled with the build. Other font names are not bundled, so readers who don't have the font installed see the generic serif or sans-serif fallback.

Colours default from the theme. A data scale uses `theme.palette`, or else the preset's sequential ramp. A layer without a data-driven or authored colour gets a context colour: fills the land colour at low opacity with a boundary outline, lines the water colour, points the accent, adjusted for mark contrast. Use `constant.color` only on layers that support it and check contrast afterward. Particle and model layers reject this override. For model scenes, inspect the materials under `theme.light` in both the closest and widest views.

## Basemap appearance

In `basemap`: `tint` (`theme`, the default for provider styles, recolours known basemap layers from theme tokens; `none` keeps the provider's colours), `labels` (`full`, `minimal` or `off`), `terrain` (`provider` `mapterhorn` or `aws-terrarium`, `exaggeration`, and `hillshade`, on by default), `sky` (sky, horizon and fog, on by default and visible when the camera pitches) and `projection` (`mercator` or `globe`). Terrain, hillshade and sky need an online provider; an `--offline` build shows only local layers.

## Size scales

Graduated symbols size by area from zero to the largest value. `maxRadius` (4–48 CSS px, default 16) sets the largest symbol's radius, on a layer's `encode` or on a shared size scale. Raise it when small values shrink to dots; lower it when large symbols cover each other or their neighbours. Use one shared size scale for every scene that compares the same quantity.

## Annotations and callouts

Each annotation becomes a callout: a label with a leader line and halo. With a `features` target, the leader ends at the drawn symbol's edge. The player places callouts every frame clear of panels, map controls, other callouts and symbols. Earlier annotations in a scene have priority. A callout that cannot be placed clear is hidden rather than drawn over something, so keep labels short and annotate only what the narration discusses. For models, leave space around the full projected object, including the rotor's sweep. Check the preview as it turns. Fade callouts with `callouts` tracks during camera moves (see [motion](motion.md)).
