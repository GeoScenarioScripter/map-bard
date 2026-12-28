# T10-summits · Unseen in pilots

Retrieved 2026-12-28 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [Natural Earth elevation points 5.0.0](https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_geography_regions_elevation_points.zip) c7465b5df43045c3b639ab26ce61128273c2391b597074077a55f06fe63e1c99

## Extraction and check

Filter the Shapefile points to featurecla = mountain inside the closed rectangle [29, 38] by [−4, 4] degrees. Keep ne_id, English label, elevation and Shapefile coordinates in source order. Prefix the ID with ne- and round only the geometry to six decimal places. The synthetic edit reduces the largest elevation by 100 m without changing the middle of the ordered sample.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived points, answer key and revision offline.

## Frozen SHA-256

- raw/mountains.csv 354e017d24ddeb659e04f934cebc43f08120ab5eb1918faaf0313f9b6cbc0991
- data/CREDITS.md e0ca0b0abc29b2eea52904d5527e420c97925d9d8f6b87dae5e172e825f2d497
- data/summits.geojson e75604b5cc79a427d1b8e15d9244146e988807fabb06cb16adbaa33bd84bd8ae
