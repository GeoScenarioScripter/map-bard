# T21-electricity · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (EG.ELC.ACCS.ZS)](https://api.worldbank.org/v2/en/indicator/EG.ELC.ACCS.ZS?downloadformat=csv) 274b71d85acdba7ecef0e28ce362d182d5c6dbcbe529acaca43e81ce781de405
- [WDI Metadata (EG.ELC.ACCS.ZS)](https://api.worldbank.org/v2/sources/2/series/EG.ELC.ACCS.ZS/metadata?format=json) 7a098742a7ccc61ba9c5ddd4fd496d8474c6e4c79efaaa37f934bec9037715c5
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI EG.ELC.ACCS.ZS for 2015 and 2023 for CIV, GHA, MLI, NER, NGA and SEN and join to Natural Earth 1:110m polygons. Compute signed percentage-point changes (2023 minus 2015). Revising Nigeria 2023 access_pct from 61.2 to 56.2 changes only NGA-change.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson 2b17d2f921786734e2d8e321258164eeb4befc593b8ac98f853bbc58b787acfd
- raw/values.csv 2c5ef6c5aa006f1546d22ec5e802d3c2994e36d8e4575fcd12bda72b5cf60b89
- data/2015.geojson 8813e43360d5a935c1f2fb1c6e454ae8cb6a7571473908a0136caab4896fcae0
- data/2023.geojson dbd473a1497f1805df32dd3b4009bcaa7315587e27f434229c1b69787e361b87
- data/CREDITS.md 4ad4e9f323af11690c1834f6221e91d900c19f70bc13a1c3a536bb40e5e37fe6
