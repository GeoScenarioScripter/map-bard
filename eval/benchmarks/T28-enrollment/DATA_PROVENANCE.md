# T28-enrollment · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (SE.PRM.ENRR)](https://api.worldbank.org/v2/en/indicator/SE.PRM.ENRR?downloadformat=csv) 46f972fe58150c0989c6b4e6b0fdf02c8828b0dbd14e1a3c29c3a075cb315f4d
- [WDI Metadata (SE.PRM.ENRR)](https://api.worldbank.org/v2/sources/2/series/SE.PRM.ENRR/metadata?format=json) 32f8b1f5d1eadde59fda81352edbaf01b2b013103d9c73f981e12145fc692f62
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI SE.PRM.ENRR for 2023 for ETH, KEN, MDG, MWI, RWA and TZA and join to Natural Earth 1:110m polygons. Preserve values above 100% without clamping. Lowering Rwanda from 153.94812 to 138.94812 keeps it highest and above 100%, changing only RWA-enrr.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson c57a7133c65afd8b9c92f742958993ba9d0afb25346916f07e9fcbd0d786a90d
- raw/values.csv 5b8afd01721b38501073a0cbdfa83dab174031294e6f1f84bcefe0b049734d87
- data/2023.geojson b4f3bfe0426380c9962e91162b94629e940ecf32fa745e0aa5682f37bf6943bc
- data/CREDITS.md 5e3a3ca0b81c86e13ec940122fed2cf6305390635700986b2a7344aa2dd5ff79
