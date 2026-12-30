# T29-mortality · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (SH.DYN.MORT)](https://api.worldbank.org/v2/en/indicator/SH.DYN.MORT?downloadformat=csv) 9476788f13a4582300ec786049d5b6cf7276db76d3393eb2793269d8d674d3ed
- [WDI Metadata (SH.DYN.MORT)](https://api.worldbank.org/v2/sources/2/series/SH.DYN.MORT/metadata?format=json) a9196af2471b7f48b66a12a9c88bbb041f23902e0dff3c210263adada7c34f77
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI SH.DYN.MORT for 2015–2024 for AGO, CMR and COD and join to Natural Earth 1:110m polygons. Compute exact elapsed-day Theil–Sen slopes (N = 10 valid years) and signed 2024 minus 2015 endpoint changes. Changing COD-2024 from 89.7 to 109.7 reverses COD-endpoint into an increase and shifts COD-trend.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson 8cb33a4781f40fe66a011e1cbf3e11e24e31d6433fcc52610f4a2ab4bf7fd37f
- raw/values.csv f63b6b832423d266612b235b4e95b63e1ce49624e7109a011a94a188ab9be4f5
- data/2015.geojson a7ab651dd064ef3ae0ee811b973cec8a21de333f51839af2024cae006ede2517
- data/2020.geojson fb5f25f0654c448f7c689645e28d1c7e0e1ed890da10c1f6db4589d6f8cdf6f6
- data/CREDITS.md cac039592ad106af79367255a47d5bd4f0850a41e0ac45bab72035710e902c9f
- data/series.geojson 5334035d5105fdb100c12e0c120f6bb7cf55048c8486d25260ae661a7301759b
