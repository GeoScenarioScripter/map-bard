# T24-protected · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (ER.PTD.TOTL.ZS)](https://api.worldbank.org/v2/en/indicator/ER.PTD.TOTL.ZS?downloadformat=csv) 817920df4da3286275a7189c28f3f48fb5f1ae026c11806ffeaae2d9272fa198
- [WDI Metadata (ER.PTD.TOTL.ZS)](https://api.worldbank.org/v2/sources/2/series/ER.PTD.TOTL.ZS/metadata?format=json) 8be7eb2b84414ffbc65e2f8fd54fe7d0e0588d4a87611610051dcc4f794594d2
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI ER.PTD.TOTL.ZS for 2016 and 2024 for BLZ, CRI, GTM, HND, NIC and PAN and join to Natural Earth 1:110m polygons. Compute signed percentage-point changes (2024 minus 2016). Revising Belize 2024 protected_pct from 26.8 to 18.8 reverses its gain into a loss.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson ad2874aec284e7f9da3c82e9526eb3d873760c92ac17f819d5be37231aa4d9c3
- raw/values.csv 245d64a90318314e7f970f0e15bb3f04a4dae76a856863801894abf93da2bf85
- data/2016.geojson 7eb4871d4843c2ad3e50adf69bdba9b9d31264ac63e1fe8d5613224987974630
- data/2024.geojson b6a33f266825aae49e82dba27987f121823c441c0454b14cdb6495ffc34f1be3
- data/CREDITS.md b8ea632c4e52d9dbbe453dbc62b6a16351470081dbf26b067f7093e107289c0f
