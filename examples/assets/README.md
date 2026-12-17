# MapBard wind turbine

[MapBard](https://github.com/GeoScenarioScripter/map-bard) dedicates the
procedural geometry in [turbine.glb](turbine.glb) to the public domain
under [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The [credit and SHA-256](turbine.json) accompany the binary. Keep the
credit in the project manifest when adding this model.

The [generator](generate.mjs) adapts MapBard's own 1.2C prototype
(`spike/c/scripts/make-models.mjs`, local commit `4ec6858`, reviewed
2026-12-17). It uses no external meshes, textures or observations.
Reference lengths are for model scaling. A story supplies its own
measurements and source credits separately.

## Use in a project

Run the built CLI from the repository root, replacing `my-project`
with your project directory.

```sh
node packages/cli/dist/bin.js --project my-project add examples/assets/turbine.glb --id turbine --attribution "Wind turbine by MapBard" --license CC0-1.0 --url https://github.com/GeoScenarioScripter/map-bard
```

The base sits at the origin, with +Y up and +Z forward. The tower's
`extras.mapbard.heightM` is 80. Both the nacelle and rotor attach to
the tower at this height. The rotor's `extras.mapbard.diameterM` is 116. This measures the full swept circle, which is wider than the
three blades' bounding box in the rest pose. The hub and blades rotate
around the rotor's local Z axis. Spin is illustrative.

For point features with positive metre measurements named `hubHeight`
and `rotorDiameter`, use these model options.

```json
{
  "assetId": "turbine",
  "parts": {
    "tower": { "heightAttribute": "hubHeight" },
    "rotor": { "diameterAttribute": "rotorDiameter", "spinAxis": "z" }
  }
}
```

## Verify or rebuild

With Node 20+ and the workspace built, run the local profile and
credit checks. They use the public core reader.

```sh
node examples/assets/verify.mjs
```

Only regeneration needs the MIT-licensed `gltfpack@1.3.0` npm tool.
Install it in an ignored directory. Its WebAssembly packer runs locally
with `-c` for meshopt, `-kn` for named nodes, `-ke` for reference
dimensions and `-vpf` for floating-point positions without extra nodes.

```sh
npm install --prefix out/turbine-tools --ignore-scripts --no-save --no-audit --no-fund gltfpack@1.3.0
node examples/assets/generate.mjs --check
```

The check regenerates in memory and compares every byte. To write a
new GLB after changing the geometry, omit `--check`, review the model
and update the digest in `turbine.json`. Repeat both checks.
