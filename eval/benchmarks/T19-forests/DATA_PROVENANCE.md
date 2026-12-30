# T19-forests · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (AG.LND.FRST.ZS)](https://api.worldbank.org/v2/en/indicator/AG.LND.FRST.ZS?downloadformat=csv) a0c43d2388654e0c22bb28cb036f77f51f37c03112bc2938cdc5a38f58dfd872
- [WDI Metadata (AG.LND.FRST.ZS)](https://api.worldbank.org/v2/sources/2/series/AG.LND.FRST.ZS/metadata?format=json) 94907b4f219beb60c027446945b2d1aa540ef848de273662ee91449b40b8529e
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI AG.LND.FRST.ZS for 2015 and 2023 for KHM, LAO, MMR, MYS, THA and VNM and join by ADM0_A3 to Natural Earth 1:110m country polygons. Compute signed percentage-point changes (2023 minus 2015). Revising Vietnam 2023 forest_pct from 47.0439557284106 to 42.0439557284106 reverses its gain into a loss.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson 37342c1539706a2071426ff151e361cb4b11f124c160ba1e41b4f720d5fcacc3
- raw/values.csv 05e685f789b1adbaf60e3c0ef616e358eaac79c810366e86e0a7c6f854abb31d
- data/2015.geojson 4bca685d3ce1a7f95a52f69916c7bb42416633ebb30996fd4e23b5f077e2edb6
- data/2023.geojson 567ca945983cb27766da5e2230e7e77c66f4c59911e608892a2b91b4a2558e46
- data/CREDITS.md ce060164c3f29cc308e6523f8cd0f4ac3d5f68803a645bcd06a2372b399119f0
