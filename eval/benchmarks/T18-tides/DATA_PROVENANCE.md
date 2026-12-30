# T18-tides · Unseen in pilots

Retrieved 2026-12-29 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [NOAA CO-OPS Water-Level Stations Metadata API](https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels) a70fbf9204e5ce3b328e1e515f235565141f78b2302b4423ca9e0cd16960b52e

## Extraction and check

Filter the CO-OPS water-level stations JSON to states CA, FL, LA, TX, VA and WA sorted by station ID. Retain station ID, name, state, lat, lng and boolean tidal and HTFhistorical flags as 0/1 integers. Prefix feature IDs with coops-. Changing Florida station 8720030 htf_historical from 1 to 0 reduces FL-htf from 17 to 16 without altering FL-total.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived features, answer key and revision offline.

## Frozen SHA-256

- raw/gauges.csv c0e24c2499f0e956a7ebc373c585553e685a946b9261968a3dcaefebc97769ca
- data/CREDITS.md 374081dd26dc8669c52631004b0d6c59f62756841d01f543f1546e6b54df23cf
- data/gauges.geojson 1e64d8790c1db2762323cb06cc254bf4537be28a447d992b49d8cf98dad5a7c9
