# T6-typhoons · Held out

[Sources, field definitions and reuse terms](data/CREDITS.md)

Select IBTrACS WP main tracks 2022299N11134, 2024225N22135 and 2024233N15148, USA_AGENCY jtwc_wp, first IFLAG character O. Retain U.S. agency coordinates, wind and pressure plus storm identifiers and UTC times. Exclude interpolated fixes and non-U.S. estimates. [Column definitions](https://www.ncei.noaa.gov/sites/default/files/2025-09/IBTrACS_v04r01_column_documentation.pdf). One millibar equals one hPa. Use the 111 selected fixes for extrema, with no time interpolation. Shanshan at 2024-08-27 12:00 UTC has 115 kt and 935 hPa.

The [federal works basis](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright) applies to the selected U.S. JTWC fields. The IBTrACS usage policy allows open distribution for research. No blanket public-domain claim is made for the international collection.

## Acquisition

Retrieved 2026-12-24 UTC. Save the responses in the listed order and run `node replay.mjs ib context` here. Upstream catalogs can change. Use the frozen extracts for scoring.

- [ib](https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.WP.list.v04r01.csv) SHA-256 39ab172fed56358977e8c41dcdaf15496a1941efb6c41c11064ecae9a8841571
- [context](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson) SHA-256 6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f

## Frozen author data · SHA-256

- CREDITS.md 90103811aea86f792e8d4468c675713bc7c11ebf0a5d881f62fd12e2c1a6d879
- countries.geojson 4e8991685131d1733a418b03f6a8eb49c5034d163218a946285421e386525c5d
- fixes.geojson 7e06ab46fdddc368ddc4a6cedc6c22c1e70998d8900b94e944a22700781f4148
- tracks.geojson ac8e28408f98d8cb0fc45a3ff483c39b9415629eaaf5b6090f1f91a23f5ffb61

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
