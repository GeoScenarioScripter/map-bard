# At three bends

Two chapters revisit the fictional gauges from
[Water and wind](../gallery-three/README.md). MapBard dedicates the
synthetic channel, banks, gauges, readings and these fixture adaptations
to the public domain under
[CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/).
All coordinates and daily means are illustrative.

- **A day on the river** introduces a single map with three bars. Focus a
  row to find its gauge on the channel.
- **The next day** opens a pair of fixed maps sharing a circle-area key.
  The last scene returns to the same channel with only the sites marked.

The title stops are `chapter:chart` and `chapter:pair`. The three scene IDs
are `chart`, `pair` and `channel`. The day files retain all coordinates and
readings, add the station ID as an explicit identifier and reverse day
two's feature order. The [gallery tests](../../../tests/v4-galleries.test.mjs)
check both days by station against the original files.

Build the workspace first, then run these commands from the repository root.
Both modes use the same local linework. Each visual run replaces the last.

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-chapter build --offline --out offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-chapter check --visual --network offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-chapter check --visual --network stub
```
