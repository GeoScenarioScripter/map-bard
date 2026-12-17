# Water and wind

A synthetic night gallery for the three.js tier. MapBard authored all six
GeoJSON files for this test and dedicates them to the public domain under
[CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/). The
coordinates are arbitrary. The channel, bank lines, access road, sites,
measurements and periods are fictional. No claim about a real river,
turbine project or local geography is intended.

## What to look for

- **High flow** shows three gauges along one winding channel. Each gauge
  represents the stretch nearest to it along the path. The daily mean
  discharges, in order, are 90, 120 and 100 m³/s. Moving dots encode
  density. Their direction and speed are illustrative.
- **Low flow** keeps the same path, gauges, camera and zero-based scale.
  Scrubbing changes the readings to 18, 24 and 20 m³/s. The callout
  gives the second day's middle reading. At the end, each stretch has
  one fifth of its original density.
- **Models** shows two instances of the
  [MapBard turbine](../../../examples/assets/README.md). The west
  hub height and rotor diameter are 75 m and 90 m. The east pair is
  115 m and 150 m. Both turbines face 163° clockwise from north.
  The night preset uses a light intensity of 0.28 to keep the shaded
  blades visible against the dark ground on small screens.
  The blades rotate about the local Z axis. Rotation illustrates the
  mechanism and carries no wind measurement. Screenshot captures pin
  the phase so the blades stay still.

## Capture

After building the workspace, run these commands from the repository
root. The offline run drops the basemap and terrain. The stub run uses
a local style and flat elevation tiles. The unavailable run checks that
local geometry survives a provider failure. Each run replaces the
project's `.mapbard-visual/` output.

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-three check --visual --network offline
node packages/cli/dist/bin.js --project fixtures/visual/gallery-three check --visual --network stub
node packages/cli/dist/bin.js --project fixtures/visual/gallery-three check --visual --network unavailable
```
