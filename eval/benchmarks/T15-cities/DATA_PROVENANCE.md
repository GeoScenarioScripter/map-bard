# T15-cities · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [GeoNames cities15000](https://download.geonames.org/export/dump/cities15000.zip) e832100583c2321047f546ffdc76e83e113e83a4206ed490cd904a2082bc7af5

## Extraction and check

Filter cities15000.txt to country codes KZ, UZ, KG, TJ and TM with population at least 600,000, sorted by descending population. Keep geonameid, asciiname, country_code, latitude, longitude, population and SRTM DEM elevation in metres. Prefix IDs with gn-. Raising Tashkent (the highest value) by 100,000 leaves the nine-city median unchanged.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/cities.csv 93190e78550965f560402a3a256fa1304213f08095d7bc45838ce88746e5241a
- data/CREDITS.md 5a62c2863bed342b7e4542be3e09c72ad49b5ef9b4bafe2720c92c8c69bb18af
- data/cities.geojson 1691692198a53f0e4558739943a8aa4f02e6229c399285fb55217199b434a73d
