# T5-demographics · Pilot-Calibrated

[Sources, field definitions and reuse terms](data/CREDITS.md)

Join Eurostat annual cells by NUTS code to Natural Earth 10m admin-1 shapes by ISO 3166-2 using the explicit crosswalk in replay.mjs. Keep Austria’s nine Länder and Spain’s single-province autonomous communities plus Ceuta and Melilla. All selected cells have values and no status flags. Omit GISCO geometry. Statistics require attribution and are not CC0. Land area ranges from 14 to 18,907 km². Use the L0008 land series rather than total area. Vienna has 1,982,097 people / 396 km² = 5,005.29545… people/km². Keep published median ages as given.

## Acquisition

Retrieved 2026-12-24 UTC. Save the responses in the listed order and run `node replay.mjs pop area ages map` here. Upstream catalogs can change. Use the frozen extracts for scoring.

- [pop](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjanaggr3?lang=en&time=2023&sex=T&age=TOTAL&geoLevel=nuts2) SHA-256 4e43ac9fc01f9d8fcac368f9eae6b2836b59a3bfde46d01ea234ef1cf1d1695a
- [area](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/reg_area3?lang=en&time=2023&geoLevel=nuts2) SHA-256 25f398d343df4fcd5b2c88166cf58beb1f78d2a0b9a458d5281aabeccf40b79d
- [ages](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjanind3?lang=en&time=2023&indic_de=MEDAGEPOP&geoLevel=nuts2) SHA-256 553b64ad0b0395de31dc1f404a20d4a26113c561e5a6e7fab6491f1e5475d897
- [map](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson) SHA-256 22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5

## Frozen author data · SHA-256

- CREDITS.md f4bb78490b9ede0ec5d32f8575f26c7e2db43e7e2639c87157d0e48b83944b70
- regions.geojson da2a6b298fbe13678fd6075cbe8b820fe3e961e8e2d29fa12f17cc8f5c4b3be9

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
