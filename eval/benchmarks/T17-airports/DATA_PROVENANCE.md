# T17-airports · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [OurAirports airports.csv](https://davidmegginson.github.io/ourairports-data/airports.csv) dec57df9a642069587ceaee73da3db098f5c0b30dbe267453b1cd54fd8d03344

## Extraction and check

Filter airports.csv to iso_country = BO, type in {large_airport, medium_airport} and non-empty elevation_ft, sorted by ident. Map scheduled_service yes/no to integer scheduled (1/0). Reducing unscheduled Potosi (SLPO) from 12,922 to 12,422 ft changes only unscheduled-max.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/airports.csv 0f2ffab18126a09a164ef7b3526a71e554c400a1eec944a689714a74ebcfe738
- data/CREDITS.md a73d72ff94b75c19d6b4e7ea54fc5e8226c53163f601e00acd3aeb9ad89fd02d
- data/airports.geojson 682edda32eecc59e39ee27a895725855cd9e24cf330a7b4f7762144f07e4d4e4
