# T25-aviation · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [WDI CSV (IS.AIR.PSGR)](https://api.worldbank.org/v2/en/indicator/IS.AIR.PSGR?downloadformat=csv) 5d5e14cd045cd68eb254d32e6c78ab465a747d3351a6e934ae579e2637b6195a
- [WDI Metadata (IS.AIR.PSGR)](https://api.worldbank.org/v2/sources/2/series/IS.AIR.PSGR/metadata?format=json) 954ef1e6041ada13e681007c2ebf176c993d1500a1188dff58c89152893efc88
- [Natural Earth 1:110m Countries GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_110m_admin_0_countries.geojson) 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Extraction and check

Extract WDI IS.AIR.PSGR for 2019 and 2023 for ARE, KWT, OMN, QAT, SAU and TUR and join to Natural Earth 1:110m country label coordinates (points only, since raw passenger counts are extensive totals). Compute percentage change relative to 2019. Revising Saudi Arabia 2023 passengers from 47979994 to 42979994 reverses its gain into a drop.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/labels.csv 68ceaa11a8ec302581b763afbe3a4b976fe18482b40f8c374f650dc92e8c67a4
- raw/values.csv 6f3ec960539426ad0e6618b3da8173978a9c9a9fa9d42379862a16c1f03bc653
- data/2019.geojson d66de72370f1a07cc5a384d2fdf8ec69573642f335a91f8483ab5074defb0e2d
- data/2023.geojson 8d7c2783e8ff426d2eb94677581e9fd079db26dd16eaf7ef141527162b10a5a7
- data/CREDITS.md d87541c8fa64c4809e9c6751d4ac5201e96f698171dfa3c21c7bea17bba95d88
