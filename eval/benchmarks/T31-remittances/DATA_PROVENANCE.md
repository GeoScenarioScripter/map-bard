# T31-remittances · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (BX.TRF.PWKR.DT.GD.ZS)](https://api.worldbank.org/v2/en/indicator/BX.TRF.PWKR.DT.GD.ZS?downloadformat=csv) ad37fb43b2b7ab756f7261f72206f43d0a22ba88c2b95b39171c5f2e9a5bc2f1
- [WDI Metadata (BX.TRF.PWKR.DT.GD.ZS)](https://api.worldbank.org/v2/sources/2/series/BX.TRF.PWKR.DT.GD.ZS/metadata?format=json) 0ec22dffe9ab40fd866eeccb655bb9a09b800695a3492e7e982f4f784dea2504
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI BX.TRF.PWKR.DT.GD.ZS for 2019 and 2023 for ALB, BIH, MDA, MKD, SRB and UKR and join to Natural Earth 1:110m polygons. Compute signed percentage-point changes (2023 minus 2019). Revising North Macedonia 2023 remit_gdp_pct from 11.6779559276851 to 14.6779559276851 turns its dip into a gain.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson a3cdb55ec69d2647fc3a58411dff49a067afd87cbe2aa5e1843edf2d2ff93a2d
- raw/values.csv 9d73877e97695e10294ed0266a990409064411bd39e3ec2d558076e83f537ec5
- data/2019.geojson 632980f8857681a2949e6673246b740d9c4ecd4ab80bff543ed6234f4ee5eb3a
- data/2023.geojson fdbe786337a08a23f8d93fbf5511b13679d912e14a826bc33f1d1fe661c9626b
- data/CREDITS.md a182a116fd840b79d09111f0dfd50bd0bc71265798a620d29980e3d2915d6b33
