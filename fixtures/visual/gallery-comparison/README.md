# Reading the river

Three split-layout scenes use the fictional gauges, daily means, channel and
banks from [Water and wind](../gallery-three/README.md). MapBard dedicates
the original synthetic data and these fixture adaptations to the public
domain under [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/).
These arbitrary locations and readings make no claim about a real river.

- **Swipe** pairs two daily means for each of the three gauges. Reveal day
  one from the left. The bars retain both values as the divider moves.
- **Synchronized maps** pair the same observations with slopes. Pan either
  pane or focus it and use the arrow keys. Home restores both cameras. Scroll
  the phone card to see the lower gauge.
- **Channel profile** orders day one's readings by upper, middle and lower
  site. The sparkline uses ordinal site order. All three samples are from
  the same day, and their spacing carries no distance or duration.

The gauge files add a common identifier equal to the original GeoJSON ID
and reverse day two's file order. The profile transposes day one's readings
into three site columns, one per file. Each represents the same channel.
The three size marks use one shared position on the bend at
`[-0.032, -0.002]`, separate from the gauge coordinates. Small dark dots
locate all three gauges on every profile panel. The
[gallery tests](../../../tests/v4-galleries.test.mjs) compare each value
with the original station and check the anchor against the channel.

Build the workspace first, then run these commands from the repository root.
Both modes use only flat local geometry. Each visual run replaces the last.

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-comparison build --offline --out offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-comparison check --visual --network offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-comparison check --visual --network stub
```
