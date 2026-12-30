# T20-cereals · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (AG.YLD.CREL.KG)](https://api.worldbank.org/v2/en/indicator/AG.YLD.CREL.KG?downloadformat=csv) 2f0dfed0651636fdb730ccb5f4506ff9cf9eedd9dbc7677bc44b7a5c020c5a0d
- [WDI Metadata (AG.YLD.CREL.KG)](https://api.worldbank.org/v2/sources/2/series/AG.YLD.CREL.KG/metadata?format=json) 6b5dbfc3825af9dc7121809907f298eaf0baec8a35d3a62292902cc0bdb670f3
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI AG.YLD.CREL.KG for 2015 and 2023 for DEU, ESP, FRA, ITA, POL and ROU and join to Natural Earth 1:110m country polygons. Compute percentage change relative to 2015. Revising Romania 2023 yield_kg_ha from 4020.8 to 3220.8 turns its gain into a drop.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson 6ec0981678185c4fca223d8cc7b0b81850db9e1bb4c7d6cda9e27a088d6d59bb
- raw/values.csv ef460c1a3ddc21204772b60ee563ed5122a5e5e0d7b375ae20c112eb6d647ffa
- data/2015.geojson 4ec27c7dc15bbb14666da4b64dbd430f526cf247b917daffc710cc5d35c758aa
- data/2023.geojson 9b3099d71ec798f62f2ce77dda2bff018e6c8bfece3003e56be5b25237c54c60
- data/CREDITS.md 4675d9b8260676400bc9076022e54c9fd4732c346b84a403f20097dcd08c054a
