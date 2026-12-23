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

The CLI copies the GLB into `assets/`. Check the lockfile's
`modelProfiles.turbine.namedNodes` for the names you plan to bind.
Build embeds each referenced asset ID once in `compiled-models.js`
and shows the credit. Unused registrations still undergo validation.

Supply GLB 2.0 with static triangle geometry and embedded PNG or JPEG
textures. Remove external references, animations and skins. Use meshopt
compression if needed. With gltfpack, use `-kn -ke` to preserve node
names and extras. Check [asset budgets](../diagnostics.md) before
placing many copies.

## Place the model

Each GeoJSON Point supplies one location. Split MultiPoints first. Declare
each measured attribute as `observedType: "number"`, `role: "quantity"`,
`level: "ratio"` and `unit: "m"`. This layer uses the Mill Run record from the repository's
`examples/projects/allegheny-front` story. The point data and model
have separate credits.

```json
{
  "id": "turbine",
  "sourceId": "turbines",
  "technique": "model",
  "filter": { "attribute": "p_name", "op": "==", "value": "Mill Run Windpower LLC" },
  "model": {
    "assetId": "turbine",
    "headingDegrees": 163,
    "parts": {
      "tower": { "heightAttribute": "t_hh" },
      "rotor": { "diameterAttribute": "t_rd", "spinAxis": "z" }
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
  axis through its origin. A looping [phase track](../motion.md) supplies the angle.
  Describe rotation as illustrative. Never infer wind speed or power
  from the animation.
- The compiler applies the layer filter first, then skips points with
  missing dimensions and warns with the count. Nonpositive or nonnumeric
  measurements and a layer with no eligible points fail compilation.

Refresh the lock after editing inputs and run `mapbard check`. Inspect
both phone and desktop. Pitch the camera to show height, zoom in enough
to resolve the smaller objects and check the silhouettes against the
ground. Verify that the base, hub and rotor stay attached at both ends
of the observed size range.

<!-- mapbard:begin visual -->

Run `mapbard check --visual` and review the model bounds on both screen sizes.

<!-- mapbard:end visual -->
