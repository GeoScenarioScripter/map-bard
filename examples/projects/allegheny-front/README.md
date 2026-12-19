# How wide is the sweep?

This four-scene story compares one turbine at each of three wind projects
near the Allegheny Front. A locator leads into three matching close-ups.
Watch the blade tips against the gold circle, a 100 m ground reference.
Each close-up uses the same nominal ground scale, pitch and model heading.
The scale bars may differ where the terrain slopes.

| Project                    | USWTDB case | Project year | Hub height | Rotor diameter |
| -------------------------- | ----------: | -----------: | ---------: | -------------: |
| Mill Run Windpower LLC, PA |     3012454 |         2001 |       65 m |         70.5 m |
| Criterion, MD              |     3135912 |         2010 |       80 m |          116 m |
| Dan's Mountain Wind, MD    |     3137016 |         2025 |      117 m |          158 m |

The years refer to project operation and can be estimates. Criterion's
record includes a 2023 partial retrofit, so its listed dimensions cannot
be taken as a description of the original 2010 turbine. A wider rotor
spans more space. These examples cannot establish a time trend, wind
speed or electricity production.

## Build and inspect

After building the workspace, run from the repository root.

```sh
node packages/cli/dist/bin.js --project examples/projects/allegheny-front check
node packages/cli/dist/bin.js --project examples/projects/allegheny-front build --out out
node packages/cli/dist/bin.js --project examples/projects/allegheny-front build --offline --out offline
node packages/cli/dist/bin.js --project examples/projects/allegheny-front check --visual --network stub
node packages/cli/dist/bin.js --project examples/projects/allegheny-front check --visual --network offline
```

Open the generated `index.html` in the project's `out/` or `offline/`.
Online stories use OpenFreeMap with a VersaTiles fallback and Mapterhorn
terrain at 1×. Offline stories use local state lines and level ground.
The reference circles are graphic aids. They describe horizontal distances
on the map, independent of slope or any physical boundary at the sites.

## Sources and limitations

Map services and data are available from U.S. Wind Turbine Database, provided by the U.S. Geological Survey, American Clean Power Association, and Lawrence Berkeley National Laboratory via https://energy.usgs.gov/uswtdb.

Hoen, B.D., Diffendorfer, J.E., Rand, J.T., Kramer, L.A., Garrity, C.P.,
and Hunt, H.E., 2018, [United States Wind Turbine Database V9.1
(September 28, 2026)](https://doi.org/10.5066/F7TX3DN0). U.S. Geological
Survey, American Clean Power Association, and Lawrence Berkeley National
Laboratory data release.

The [database homepage](https://energy.usgs.gov/uswtdb/) identifies the data
as public domain and requests the acknowledgement above. The
[release metadata](https://energy.usgs.gov/uswtdb/assets/data/uswtdb_V9_1_20260928.xml)
sets out field definitions and qualifications. All three selected records
have `t_conf_atr = 3` and `t_conf_loc = 3`, the highest categories for
agreement among attribute sources and imagery support for the location.
These categories provide no numerical error bounds. Locations are
approximate. The models use the reported hub height and rotor diameter.
Other shapes, orientation, lighting and blade rotation are illustrative.

- The [MapBard turbine](../../assets/README.md) is an original CC0-1.0
  model embedded once and reused. It is a generic representation of all
  three designs.
- Locator lines come from the [2024 Census Bureau generalized state
  boundaries](https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2024/State_County/MapServer/8)
  via the [Potomac context file](../potomac-night/data/potomac-states-context.geojson).
  The U.S. public-domain geometry gives regional context only.

## Reproduce the data

The [three original CSV rows](source/uswtdb-v9.1.csv) include the national
header and all fields, in story order with LF endings. They come from the
[official CSV download](https://energy.usgs.gov/uswtdb/assets/data/uswtdbCSV.zip)
accessed 2026-11-09. The download link can change with each release.
Only the 2026-09-28 v9.1 archive matches these SHA-256 values.

| Input                    | SHA-256                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| uswtdbCSV.zip            | `aabd87ee12357819d40128282b43edef3b8c6f2a6df06fe4b7e882b72c04bee6` |
| uswtdb_V9_1_20260928.csv | `a77c72ca94e3882bd6995d6bb5a933c3f39b776b4afb127d2cd9ca591964c0ac` |
| uswtdb_V9_1_20260928.xml | `223051390714fdd7af22299352182f742df984e6255f922f92915f87b64e3894` |

For each project the chosen case ID is the lowest with at least 65 m
clearance on both axes from the nearest zoom-17 Web Mercator tile edge.
This keeps each 50 m radius clear of tile seams that can draw streaks on
the terrain. Each project's records share the dimensions shown here.
The selection serves the visual comparison and preserves every original
coordinate.

[prepare.mjs](source/prepare.mjs) reads the three cases, carries
`p_name`, `t_hh` and `t_rd` into point properties and uses
`xlong`, `ylat` for position. The feature ID is `wt-` plus `case_id`.
It computes a 50 m radius on a sphere of radius 6,371,008.8 m and
keeps regional sections of the MD, PA and WV outer boundaries.
For a latitude φ, each close-up zoom is
`17.04 + log2(cos(φ) / cos(39.665°))`, rounded to five decimals, to
compensate for Mercator scale.

To regenerate from the local subset, run the first command. To re-extract
the subset from an archived v9.1 file, pass the unpacked CSV path as the
optional argument. The script checks its hash before writing. The final
command verifies that a repeat run leaves the tracked data untouched.

```sh
node examples/projects/allegheny-front/source/prepare.mjs
git diff --exit-code -- examples/projects/allegheny-front/data examples/projects/allegheny-front/source/uswtdb-v9.1.csv
```
