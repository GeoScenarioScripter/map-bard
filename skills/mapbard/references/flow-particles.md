# Flow particles

Use `flow-particles` in a format 0.2 or 0.3 project to compare readings assigned to stretches of a line. A denser stretch represents a larger reading. Keep the unit, observation period and assignment rule visible. If the claim depends on measured travel time, speed, direction or individual trajectories, use timestamped tracks with `trip` instead.

## Bind a path and observations

In a copy of the repository fixture `fixtures/v3-foundation/project`, append this layer to the first scene's `layers`. The data are synthetic. For your own project, substitute registered IDs and the measured attribute. Omit `filter`, `encode`, `classification`, `constant.color` and `constant.radius`.

```json
{
  "id": "flow",
  "technique": "flow-particles",
  "sourceId": "path",
  "particles": {
    "path": ["path/channel"],
    "density": {
      "sourceId": "first",
      "attribute": "reading",
      "reaches": "nearest-gauge"
    },
    "spacingAtMaxPx": 14.56,
    "speed": "medium"
  }
}
```

List line references in travel order, all from the layer source. The engine connects multipart geometry by position. Set `reverse: true` inside `particles` to reverse the complete path. Inspect bridged gaps and gauge offsets in the compiled `particle-reaches` source before describing a stretch. Use a regional Mercator path without an antimeridian crossing.

The density source must have point features with stable IDs. Declare a numeric, nonnegative ratio quantity with a unit. Set its `label` to the name readers should see. Choose a reach rule that the data supports.

| Rule               | How readings apply                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `nearest-gauge`    | Split halfway between consecutive projected gauges along the path.                                    |
| `upstream-gauge`   | Use the preceding gauge. Leave the stretch before the first gauge empty.                              |
| `downstream-gauge` | Use the following gauge. Leave the stretch after the last gauge empty.                                |
| Explicit array     | Use ordered, disjoint fractions of the full route, e.g. `[{"observation":"west","from":0,"to":0.5}]`. |

Automatic rules need distinct projected gauge positions. An uncovered interval or a null reading leaves a gap with a warning. A measured zero draws no dots. Explain the difference in the narration.

## Compare two periods

In a later scene, repeat the layer, change `particles.density.sourceId` to the next period (`second` in the fixture) and add `"transition": {"from": {"sceneId": "first"}}` to the layer. Supply `layerId` inside `from` when the IDs differ. The engine joins by observation ID and shares the scale from zero to the highest represented reading across linked periods. Keep the path, direction, gauge IDs, reach boundaries, attribute, unit and spacing fixed. Missing comparison readings block the build. The morph changes the opacity of existing particles. Use a `morph` track for custom timing.

## Check readability and motion

- `spacingAtMaxPx` defaults to 12 CSS pixels at the first linked scene's camera zoom. Increase it across all linked layers if dots merge in the widest shot. Aim for up to 10,000 allocated slots and keep the story within 50,000.
- Speed and direction are illustrative. The longest reach targets roughly 15, 30 or 60 CSS pixels per second at reference zoom for `slow`, `medium` (default) or `fast`. Shorter reaches make whole laps per cycle. An explicit phase duration overrides this timing. Use [phase](../motion.md) for the loop and `opacity` for a fade. The default reduced-motion view holds the dots still.
- For a real river at that scale, verify the channel against detailed geometry. When terrain matters, also inspect a live build. Keep the legend visible and describe how sparse observations were assigned.

<!-- mapbard:begin static -->

The synthetic fixture reaches zooms 12 and 13, so expect `PARTICLE_PATH_DETAIL` in each scene.

<!-- mapbard:end static -->

<!-- mapbard:begin visual -->

Run `mapbard check --visual --network offline` and inspect the phone and desktop frames.

<!-- mapbard:end visual -->
