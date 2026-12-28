# T4-seismicity · Pilot-Calibrated

[Sources, field definitions and reuse terms](data/CREDITS.md)

Use the exact ComCat query below. Require locationSource and magSource both us and a magnitude type starting with mw. Keep the event ID, origin time, update timestamp, moment magnitude and type, depth and coordinates. Discard place text and other fields. For the median of 1,192 depths, the middle entries are 13.57 and 13.59 km. The largest magnitude belongs to us2000ahv0 and the deepest event is us7000n0ka. The northernmost latitude is 61.506°, where a fixed projected Mercator cell covers about 23% of its equatorial ground area.

## Acquisition

Retrieved 2026-12-24 UTC. Save the responses in the listed order and run `node replay.mjs quake context` here. Upstream catalogs can change. Use the frozen extracts for scoring.

- [quake](https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=2015-01-01&endtime=2025-01-01&minlatitude=-5&maxlatitude=65&minlongitude=-170&maxlongitude=-60&minmagnitude=4.8&eventtype=earthquake&orderby=time-asc) SHA-256 0e95cd2e4df18057d3eb9b383cb32f38fc9168e1b7253971f21c1e2ca0efe941
- [context](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson) SHA-256 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Frozen author data · SHA-256

- CREDITS.md 71e02d87942c66054d3a21704e1a88bde23cd35b5b42d3ecba1ad237cd1db723
- countries.geojson 63d099ce8268539766d87f5f4bdca9627e185072c4d3e91fcf8253048ae9624c
- events.geojson af3a4a97c25738dfcbd77cfc13c1200aa891dc960a83bb9c20142501fded2a44

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
