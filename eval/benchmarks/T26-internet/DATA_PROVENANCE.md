# T26-internet · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (IT.NET.USER.ZS)](https://api.worldbank.org/v2/en/indicator/IT.NET.USER.ZS?downloadformat=csv) 3032cd71d93de11778ed94063eca8a5fe76a9f3d13d8cee253f0907f9465c3e7
- [WDI Metadata (IT.NET.USER.ZS)](https://api.worldbank.org/v2/sources/2/series/IT.NET.USER.ZS/metadata?format=json) d9df34eed80a0b4831ae7ca6f7038d83433a952fd1d64d072cea2e71320bbd58
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI IT.NET.USER.ZS for 2015–2023 for BWA, NAM and ZAF and join to Natural Earth 1:110m polygons. Retain BWA-2023 as explicit null (8 observed years, 1 missing). Compute exact elapsed-day Theil–Sen slopes using YYYY-01-01 dates and observed endpoint changes (2022−2015 for Botswana, 2023−2015 for Namibia and South Africa). Changing ZAF-2023 from 78.33670044 to 48.33670044 reverses ZAF-endpoint into a loss and shifts ZAF-trend.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson eee1c3d598658b15ccf51bdd79281b8aa13739e6d530dfd20315fbad7837819b
- raw/values.csv 71818bf6a74598836129ba06be02b76595532e018181f36c6a3847e69b5c0ced
- data/2015.geojson 282ca99b053b0e3adab90c321b3da4238bc94080e92065de25e60e6aa5baddfd
- data/2022.geojson aa6c57ef1dbd61fe94d82c69dcdce31c1c0f01b6c3338d0d7cfe1435f1c1cf6f
- data/CREDITS.md b0c5680554ec02673df409b14b0b09fe35a71b3db40fb1713e20d231bb8001eb
- data/series.geojson a5cde11cd9d317d5778119d01fd565c2217d717d98e1fae2899c2d178267f365
