# Compare observations at the same places

Use a scene's `comparison` to compare geography, its `chart` for exact values, or both. Each reads the same scene layers. The CLI takes values from registered sources. Do not copy numbers into chart rows. For a ring or ghost on one map, use the separate [change technique](../techniques.md).

## Choose the view

| Scene field       | Choice            | Reader task                                                                                                                                           |
| ----------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `comparison.mode` | `swipe`           | Reveal two periods at the same location. Supply `initialFraction` from 0 to 1 for the first panel's visible share.                                    |
|                   | `synced`          | Explore two equal maps together. They stack on phones.                                                                                                |
|                   | `small-multiples` | Scan two to four fixed panels at the same extent.                                                                                                     |
| `chart.kind`      | `bar`             | Read magnitudes for one or more series, grouped by feature.                                                                                           |
|                   | `slope`           | Compare exactly two named endpoints. Don't imply observations between them.                                                                           |
|                   | `sparkline`       | Read at least three ordered samples. Set `chart.orderLabel` to describe the actual order. Spacing represents sequence, so disclose unequal intervals. |

Give each panel a unique `id` and a distinct local `layerId` in reading order. Omit `initialFraction` outside swipe. When combining views, `chart.layerIds` must match the panel layers in exactly that order. A chart can show a subset of features. List each once in `featureIds`, in row order. Provide **either** a declared string `labelAttribute` with consistent nonblank names across sources **or** a `labels` object keyed by exactly the selected feature IDs.

## Check the data first

- Register a different point source per observation. Inspect **all** features, even those omitted from the chart. Each needs one location and a finite, nonnegative ratio measure. Zero has no circle area. Keep its text visible and never substitute zero for missing data.
- Across sources, require the same set of feature IDs. Use the IDs resolved by each resource's `featureId` rule, including when a property overrides a raw GeoJSON ID. Declare exactly one attribute with `role: "identifier"` under the same name in every source. Its values must be unique nonblank strings or safe integers within a source. For each repeated feature ID verify that both the identifier value (including type) and coordinates match exactly. Row order is irrelevant. If the sites moved or identities are uncertain, tell the story in separate scenes.
- Use `graduated-symbol` with `encode.visualVariable: "size"`. Match attribute name, unit, level and denominator across observations. Put all series on one zero-based size scale through `sharedScales` for multiple layers. A single-series bar can use its own size scale. Give each observation a distinct `observationLabel` and keep it identical on the resource and scale member.
- Keep the scene static with Mercator, pitch zero, no camera moves, layer tracks, filters or authored controls. Only constant `point`, `line` or `fill` context may accompany the series. Keep 3D or animated layers in other scenes. For synchronized maps and small multiples use `"basemap": {"provider":"none"}` in `mapbard.json` and omit callouts and anchored media. This basemap applies to the whole project. Choose swipe if the story needs online terrain.

## Try a two-day comparison

From a MapBard source checkout, start with the two USGS files in `fixtures/v4-foundation/data/`. These are approved station-local daily means. Outside the checkout, adapt the IDs, attributes, units, dates, credit, qualifications and camera to your own verified files.

```sh
mapbard init gauges
mapbard --project gauges add fixtures/v4-foundation/data/potomac-2024-10-01.geojson --id first --attribution "U.S. Geological Survey daily values"
mapbard --project gauges add fixtures/v4-foundation/data/potomac-2025-10-01.geojson --id second --attribution "U.S. Geological Survey daily values"
mapbard --project gauges inspect
```

Edit `gauges/mapbard.json`. Set the title and intent, `"layout": "split"` and `"basemap": {"provider":"none"}`. For both entries in `resources.data`, make these changes.

1. Keep GeoJSON feature IDs. Change the drafted `station_id` role to `identifier`. Keep `station_name` as a string.
2. Check that `daily_mean_discharge` is a numeric `quantity` at level `ratio`. Set its `unit` to `ft^3/s` and `label` to `Daily mean discharge`.
3. Set `observationLabel` to the file's date. Copy the corresponding `attribution` object from `fixtures/v4-foundation/mapbard.json` to retain the source URL, licence and qualifications.

Replace `gauges/story.json` with this file.

```json
{
  "formatVersion": "0.2.0",
  "scenes": [
    {
      "id": "days",
      "title": "Potomac gauges",
      "narration": "Compare two October days at each gauge. Two days cannot establish a trend.",
      "camera": { "center": [-77.65, 39.35], "zoom": 7 },
      "annotations": [],
      "layers": [
        {
          "id": "before",
          "sourceId": "first",
          "technique": "graduated-symbol",
          "encode": { "attribute": "daily_mean_discharge", "visualVariable": "size" }
        },
        {
          "id": "after",
          "sourceId": "second",
          "technique": "graduated-symbol",
          "encode": { "attribute": "daily_mean_discharge", "visualVariable": "size" }
        }
      ],
      "comparison": {
        "mode": "swipe",
        "panels": [
          { "id": "left", "layerId": "before" },
          { "id": "right", "layerId": "after" }
        ],
        "initialFraction": 0.5
      },
      "chart": {
        "kind": "bar",
        "layerIds": ["before", "after"],
        "featureIds": ["USGS-01638500", "USGS-01613000", "USGS-01646500"],
        "labelAttribute": "station_name"
      }
    }
  ],
  "sharedScales": [
    {
      "id": "discharge",
      "visualVariable": "size",
      "members": [
        {
          "sceneId": "days",
          "layerId": "before",
          "sourceId": "first",
          "observationLabel": "2024-10-01"
        },
        {
          "sceneId": "days",
          "layerId": "after",
          "sourceId": "second",
          "observationLabel": "2025-10-01"
        }
      ]
    }
  ]
}
```

## Verify the interaction

Run `mapbard lock`, `mapbard check` and `mapbard check --visual --network offline` inside the project. Inspect the [capture states](../diagnostics.md) and open `mapbard preview`. Check both desktop and phone widths. The example retains the full USGS qualifications, so expect `TEXT_OVERFLOW_LIKELY` and scroll the phone sheet to check the last row and both notes.

- Tab to the divider. Right or Up increases the first share, Left or Down decreases it. Home and End reach 0% and 100%. Check that dragging changes only the reveal. Both periods and exact chart values should remain legible at the endpoints.
- Tab through chart rows or hover to preview a station. Press Enter or Space to pin it, Escape to clear it. Tap a reading and a visible mapped symbol. Check that each selects the correct station without moving the divider. Compare all six values against the two files by ID, including Point of Rocks in the first row.
- To try `synced`, change the mode, remove `initialFraction` and repeat the checks. Focus either pane and pan with arrow keys or zoom with + and −. Home or Reset should restore both maps. Check alignment after resizing. For `small-multiples`, verify fixed extents and panel order. For [chapter](../layout.md), scroll forward and back through the title and check that pins clear on scene exit.
