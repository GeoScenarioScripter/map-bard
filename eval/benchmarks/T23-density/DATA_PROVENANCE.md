# T23-density · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (EN.POP.DNST)](https://api.worldbank.org/v2/en/indicator/EN.POP.DNST?downloadformat=csv) 1fe5273a85070480370b2b41c0bf994c2fbe15815af389a9106e4c35d87e65fd
- [WDI Metadata (EN.POP.DNST)](https://api.worldbank.org/v2/sources/2/series/EN.POP.DNST/metadata?format=json) 304322f0380ea7e9d935879a4db1ce60c6cdf365d07a11b7aa00141da8e30d9d
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI EN.POP.DNST for 2023 for DZA, EGY, JOR, LBN, MAR and TUN and join to Natural Earth 1:110m polygons. Compute each country value and the six-country median. Lowering Lebanon (the highest density) from 564.368817204301 to 464.368817204301 leaves the median unchanged.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson f68a7500bd8d8722c44fa21e67d783922a54642334534e5eb22ab9f0c8dfc862
- raw/values.csv fdc96a01d97cbb6c2072ae07739adb7827dcb751fdb3803c2447eab57e497042
- data/2023.geojson c3c87f11574b3037ffacb5882c120b6601226ac37179291850f338368866de09
- data/CREDITS.md 1f6bc25c27c7ab6bcd2077599087504ba99f0c074812ac54d9dc1f5e0260e931
