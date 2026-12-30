# T27-gdp · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (NY.GDP.PCAP.KD)](https://api.worldbank.org/v2/en/indicator/NY.GDP.PCAP.KD?downloadformat=csv) 3be3e1fc849fc1705f57296c09b2862369117866f18a8e19183b9457ee31e773
- [WDI Metadata (NY.GDP.PCAP.KD)](https://api.worldbank.org/v2/sources/2/series/NY.GDP.PCAP.KD/metadata?format=json) 34551c557069d73b73d5a9c2b2ff5febede380f6b46c2dae2890471d80c01d02
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI NY.GDP.PCAP.KD for 2015 and 2024 for DNK, EST, FIN, LTU, LVA and SWE and join to Natural Earth 1:110m polygons. Compute percentage change relative to 2015. Revising Finland 2024 gdp_pcap_usd from 45301.6153007356 to 40301.6153007356 reverses its gain into a decline.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/shapes.geojson c358225511c165c7d216c816df704df2a08fbdf3643576d574355e37710dd4bf
- raw/values.csv be6a843725c58e118d83ea7d3543984f5afde3734ec929783a37ac0ab8da16d7
- data/2015.geojson 261dc788ec628dc647123cfcf3658b991d2f30a3759eecde1762be89c5ef53e3
- data/2024.geojson e617073eb317f8e7160c3f722153e736ab25a9572a0b9c08b571af43544f1447
- data/CREDITS.md ad80b0cd39f80b61cbdca5f443a4304b6dab439016760b2394b14fe3d81d558d
