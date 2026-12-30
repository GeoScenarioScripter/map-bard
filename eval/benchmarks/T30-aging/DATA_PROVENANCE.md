# T30-aging · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (SP.POP.65UP.TO.ZS)](https://api.worldbank.org/v2/en/indicator/SP.POP.65UP.TO.ZS?downloadformat=csv) ae8a2537ced8c93942b03386d2d99c6af64b67cddc581c69aee33e18860f7f8e
- [WDI Metadata (SP.POP.65UP.TO.ZS)](https://api.worldbank.org/v2/sources/2/series/SP.POP.65UP.TO.ZS/metadata?format=json) 3fcde9df270d32c660f315e8a37763b414d9981629169fc12b5fe79292dfab22
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI SP.POP.65UP.TO.ZS for 2015 and 2024 for AUS, CHN, IDN, JPN, KOR and MNG and join to Natural Earth 1:110m polygons. Compute signed percentage-point changes (2024 minus 2015). Revising Australia 2024 pop65_pct from 17.7300159228367 to 15.7300159228367 changes only AUS-change.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson f44e8f919966d46669806bdbff5cdad9c532baef22cb4b6d223c0126b9c9e460
- raw/values.csv ac445af9a1835fbefd5b0bff6f7ac8132644bcdc7436cc46fc7306bb57676a63
- data/2015.geojson 68f63f62bac7cde64aa18e53ba5826393943f8de322e33413025fabbf7743183
- data/2024.geojson 6613364ea5ab0bdbee10fb073731423fe8388c1aa014cbd70710b01d5df2d20f
- data/CREDITS.md f3b8fe5f5b5cdffa888b8762e2a11dc0d1f5c837bc034f276b7a306fd8f3fd40
