# Two October days on the Potomac (night)

The night variant of the [Potomac example](../potomac/README.md). It shares that project's data, photograph and `story.json`; its `mapbard.json` differs only in `theme` (`night`) and `basemap.style` (OpenFreeMap Dark). The encoding is the same: 3D columns for 2024 on one shared height scale, change columns for 2025 that shrink from their 2024 heights beside translucent 2024 ghosts, with compiled change labels, and rings and discs at the top-down end. The night theme supplies its own column, change and light colours. See the atlas README for the story, the encoding, the motion and the commands, with `--project examples/projects/potomac-night`.

## V3 river particles

Warm dots over the dark river show the same nearest-gauge readings and use the same density scale as [the atlas variant](../potomac/README.md#v3-river-particles). Speed and direction are illustrative. Dots thin with the columns in 2025 and disappear for the final three scenes.

## V4 gauge comparison

The third scene pairs the 2024-10-01 and 2025-10-01 readings at each USGS gauge. Drag the divider or use its arrow keys. Choose a station row to highlight the gauge. Both dates stay in the chart as you move the divider. The [atlas controls and scale](../potomac/README.md#v4-gauge-comparison) apply here too. Circle area and bar length share the same range of 0 to 23,600 ft³/s. Scroll the phone card to read the station-day qualifications.

### V2 review fixes (2026-11-08)

The shared height scale now maps 23,600 ft³/s to 60,000 m in all three
height scenes, with constant 2.6 km column footprints. This display height
is not water depth; values and proportions are unchanged. V2 used a comparison
zoom of 8.7. V3 uses 8.55 to clear the phone controls. Before ghosts use the theme foreground at 45%
opacity. The river flight keeps a wider view (zoom 7.7, pitch 50°), then
returns to a wide north-up overview before closing in, keeping gauges clear
of the story panels at desktop and phone sizes. The closing pull-back starts
with all three gauges in view, including when the fallback notice is shown.
