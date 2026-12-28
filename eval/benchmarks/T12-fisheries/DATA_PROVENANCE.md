# T12-fisheries · Unseen in pilots

Retrieved 2026-12-28 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV](https://api.worldbank.org/v2/en/indicator/ER.FSH.PROD.MT?downloadformat=csv) 86fa8f0591e75e97e625b8b724c81bf0f08950739bcbf0cb8d2a2430a8e7abf0
- [Natural Earth countries 5.1.1](https://naturalearth.s3.amazonaws.com/110m_cultural/ne_110m_admin_0_countries.zip) 0f243aeac8ac6cf26f0417285b0bd33ac47f1b5bdb719fd3e0df37d03ea37110

## Extraction and check

Use WDI 2023 and 2024 values for ARG, BRA, CHL, COL, ECU and PER. Join each Country Code to the Natural Earth ADM0_A3 label coordinates. Only country label locations represent these totals. For Colombia the original percent change is 100 × (704070 − 629153.563) / 629153.563. Replacing the later value with 604070 reverses the sign.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived points, answer key and revision offline.

## Frozen SHA-256

- raw/labels.csv be1b7fd260b343c8f5d844faf3b83ec31f3065adb480c8e04f401da5f1f79dd0
- raw/production.csv c365292a5a74aaa55af59e4e0c2ac7744a74a2d7b5974ccbf5c4cdb864835594
- data/2023.geojson 546f855fe2452c4ba9e2f9c9b81dbe9b017671666e758c7b7f4b55c386526ee9
- data/2024.geojson 804a9e7b20cb1718108ff1e36717ba190218af58ed2edd4841941bd063743e74
- data/CREDITS.md caef5462bf13ec46940a7206447a8b4b56d0a88ba33ae0dc93fce19fba71d610
