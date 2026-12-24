# T1-potomac · Development

[Sources, field definitions and reuse terms](data/CREDITS.md)

Start at repository revision de1f478. Take examples/projects/potomac/data/potomac-{2024,2025}-10-01.geojson. Retain each feature ID, point and only the properties listed in the snapshots. The upstream 2024 and 2025 file hashes are 517eb654caa03bc030882b50053afdf1644d1eb1166b072e92aa91c5a3daf30e and 92ddb1b06bd1920bae501c5fc14a8f3cf625828766a469232719d832e036fd51. The corresponding six original responses and URLs are under examples/projects/first-slice/source (retrieved 2026-10-19 Asia/Shanghai). Copy potomac-states-context.geojson unchanged. Replay the river separately from Natural Earth feature 370River, taking its single line without simplification.

Join station IDs. Subtract the earlier reading from the later one, divide by the earlier reading and multiply by 100 for the percentage. Point of Rocks gives 2,020 − 23,600 = −21,580 ft³/s, about −91.44%.

## Acquisition

Retrieved 2026-12-24 UTC. Save the responses in the listed order and run `node replay.mjs river` here. Upstream catalogs can change. Use the frozen extracts for scoring.

- [river](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_rivers_lake_centerlines.geojson) SHA-256 bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a

## Frozen author data · SHA-256

- 2024.geojson 24bda7674ec9b9be1bf4360bb7410f83bdab0208d627e11e84fbe7aac15a3f9a
- 2025.geojson 1305b550cd15e9f797b0b33eedeac2e79e067a3698840439bf9e2e51549b0051
- CREDITS.md 779a3e4c59b018fe8486356d7284128780515ec6a6fb7c7c15265576fcf2eb22
- river.geojson aa9c1460b37ca7b9d36019fd5a9af851368ab0fa6572f06b8dcaf21da4380ed9
- states.geojson 852616c38611ac39ac9f3cf38adb4ba77497a8b5f9a1203df94ee63f72ffc392

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
