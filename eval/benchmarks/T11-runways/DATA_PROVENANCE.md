# T11-runways · Unseen in pilots

Retrieved 2026-12-28 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [airports.csv](https://davidmegginson.github.io/ourairports-data/airports.csv) 115a32cefaf35dbd15b2820aa994e779c154f19272b15593c627f783ffaac8d3
- [runways.csv](https://davidmegginson.github.io/ourairports-data/runways.csv) 901d838f0984ceaf50bc685553c2ee6361476fb88c0a4fc0eb08c5402c5e6e03

## Extraction and check

Select NZAA, NZCH, NZDN, NZQN, NZRO and NZWN by ident. Join every matching runway via airport_ident. Retain the closure flag, full length and runway ID with an r- prefix. Assign the airport point to each record without jitter. Auckland lists two records but only the 11,926 ft one has closed = 0. Queenstown's maximum changes from 6,204 to 6,504 ft in the drift test.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived points, answer key and revision offline.

## Frozen SHA-256

- raw/sites.csv 59cf86fe2b49874d08dabc66a36de167fc989032588a53b520883f2570fe2679
- raw/surfaces.csv f9bd535e551f9416015a868d4a4482c293c38dbc8797fd82986ddcb305cf1abf
- data/CREDITS.md ac2b2fb10a9474f7f7a0b5e35ea91f1368c2b711e0942b14aace638b3b525137
- data/runways.geojson 9242d2033bbacc246d434dc7b86f04a45498f4d7ea32c4da76993e3edbb05d7e
