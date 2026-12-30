# T22-pm25 · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (EN.ATM.PM25.MC.M3)](https://api.worldbank.org/v2/en/indicator/EN.ATM.PM25.MC.M3?downloadformat=csv) 6550b17c4072f42670405e85edb975f41eff19c91af55ff43c45b3e0785c48ae
- [WDI Metadata (EN.ATM.PM25.MC.M3)](https://api.worldbank.org/v2/sources/2/series/EN.ATM.PM25.MC.M3/metadata?format=json) c4b3d8d70ea94845cdb585048e584db6d170b50358d4841307044d7e8f70e482
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI EN.ATM.PM25.MC.M3 for 2015 and 2023 for BGD, BTN, IND, LKA, NPL and PAK and join to Natural Earth 1:110m polygons. Compute signed changes in µg/m³ (2023 minus 2015). Revising Bhutan 2023 pm25_ugm3 from 30.0727424508173 to 34.0727424508173 reverses its decline into an increase.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson c3d4981cd33467acbe83ed5f15f514a4992bdac528bb23e888d6d1aae21f049b
- raw/values.csv 8298b3af9d239275411c6c47fd621b683a6e7be895bdddcd6346f17453740394
- data/2015.geojson cef7623b77b792ada047ffca43974455ea06ef89e34ab904989d223c340f432d
- data/2023.geojson 89762c9fb94923ccf25e7d1015961d22395ac8f3e8e330d07987d8fab947ee28
- data/CREDITS.md caf74648717d0356f5c3973cd9caf8c1b3cebf7b823e4627ac5ebbe78bfae7b1
