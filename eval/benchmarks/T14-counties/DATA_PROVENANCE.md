# T14-counties · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [U.S. Census Bureau 2024 Gazetteer Counties](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_counties_national.zip) 3c337402b5c6e8d5aa26b4278ccf4edc8989f2683765b3ffbf22296cdb2df3a0

## Extraction and check

Filter 2024_Gaz_counties_national.txt to the six Michigan Great Lakes counties (GEOIDs 26003, 26029, 26069, 26083, 26089, 26141), keeping USPS, GEOID, NAME, ALAND_SQMI, AWATER_SQMI, INTPTLAT and INTPTLONG sorted by GEOID. Prefix feature IDs with fips-. Compute water_sqmi / land_sqmi for each county. Revising Keweenaw County water_sqmi from 5426.154 to 2426.154 lowers only its ratio.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/counties.csv 3957f5ff651362898c007aa8096000f1ab2636f5ff4c5acca39ae7fc3774a44f
- data/CREDITS.md 34edc7dfc0e223fdef08946bbf402bee9ebbd427439a12ba57fcbf5fbe41cfae
- data/counties.geojson 77c8dd0bd325906068fe260fc5a17d87f27e71f17605ad8968ddb8f62f82dafa
