# Model layers

Use `model` for a physical object at its actual size on a Mercator map.
For quantities such as output or capacity, use a column with a labelled
scale. A model cannot take an `encode` block or a colour or radius override.

## Register the asset

Use a self-contained local GLB released under CC0-1.0. Verify the rights
and record the actual source URL. For the bundled MapBard turbine,
from the repository root and with a project at `./story`, run

```sh
mapbard --project ./story add examples/assets/turbine.glb --id turbine --attribution "Wind turbine by MapBard" --license CC0-1.0 --url https://github.com/GeoScenarioScripter/map-bard
```

The CLI stores the model locally. Build embeds each referenced asset
once and shows the credit. Unused registrations add no model payload.
Pack meshes with meshopt if needed. Use `-kn -ke` with gltfpack to preserve
node names and extras. Keep textures embedded as PNG or JPEG.

## Place the model

Each GeoJSON Point supplies one location. Split MultiPoints first. Declare
each measured attribute as `observedType: "number"`, `role: "quantity"`,
`level: "ratio"` and `unit: "m"`. A layer in `story.json` can then bind
actual hub heights and rotor diameters from the point source.

```json
{
  "id": "turbines",
  "sourceId": "sites",
  "technique": "model",
  "model": {
    "assetId": "turbine",
    "headingDegrees": 225,
    "parts": {
      "tower": { "heightAttribute": "hub_m" },
      "rotor": { "diameterAttribute": "diameter_m", "spinAxis": "z" }
    }
  }
}
```

- Heading is clockwise from north in [0, 360), default 0. GLB axes are
  +Y up, +Z forward. The model origin sits on the terrain, or at sea
  level without terrain. Omit `parts` for a static model in native metres.
- Name each bound node exactly once in the default scene. Bind one positive
  dimension per node. Height scales local Y. Diameter scales all three
  axes uniformly. Both scale about the node origin. A bound child follows
  the scaled attachment point but retains its own measured dimensions.
- Use node `extras.mapbard.heightM` or `extras.mapbard.diameterM` for the
  reference length in the original GLB when a bounding box does not
  represent the physical measurement, as with a swept rotor. Without
  this metadata the player uses the subtree's local Y extent for height
  or its largest local extent for diameter.
- A declared `spinAxis` (`x`, `y` or `z`) spins around the node's local
  axis through its origin. A looping phase track supplies the angle.
  Describe rotation as illustrative. Never infer wind speed or power
  from the animation.
- The compiler applies the layer filter first, then skips points with
  missing dimensions and warns with the count. Nonpositive or nonnumeric
  measurements and a layer with no eligible points fail compilation.

Refresh the lock after editing inputs and run `check --visual`. Inspect
both phone and desktop. Pitch the camera to show height, zoom in enough
to resolve the smaller objects and check the silhouettes against the
ground. Verify that the base, hub and rotor stay attached at both ends
of the observed size range.
