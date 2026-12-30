# T16-stations · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [NOAA NCEI GHCN-Daily Station Inventory](https://www.ncei.noaa.gov/pub/data/ghcn/daily/ghcnd-stations.txt) c0269123866a93632092b211a78aa8263a48ebcf8636e361b80351d1b6822056

## Extraction and check

Filter ghcnd-stations.txt to Norwegian stations (ID prefix NO) flagged GSN in columns 73–75. Keep station ID, latitude, longitude, elevation in metres, station name and network code sorted by station ID. Raising Fokstua (the sole mountain station at 952 m) by 100 m leaves the median of 15.5 m unchanged.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/stations.csv f0cd2d0ffd288f456afd9bf646263b439fd343fd825cdb3dff2a6b7230a67df8
- data/CREDITS.md 42fcb29d93169c4704d0a734e25560d74b3109f7810ca531efb763cbe449502a
- data/stations.geojson df6e696aeaaf64eb816273cfdf2b4702588df5a09c8c8826c2d3dbf760555a20
