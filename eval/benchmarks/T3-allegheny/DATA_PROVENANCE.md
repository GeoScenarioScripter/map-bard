# T3-allegheny · Development

[Sources, field definitions and reuse terms](data/CREDITS.md)

Use examples/projects/allegheny-front at de1f478. The [USWTDB download](https://energy.usgs.gov/uswtdb/assets/data/uswtdbCSV.zip) was accessed 2026-11-09. Its README records the archive hashes and selection by tile clearance. Join data/turbines.geojson to source/uswtdb-v9.1.csv (SHA-256 36916073aeb43f5a02fb8293723d2b1bc250adb7e1f0c45e6d65e9f8824abb70) on wt- plus case_id. Add p_year, nullable t_retro_yr and t_cap divided by 1,000. Dan’s Mountain gives 6,100 kW / 1,000 = 6.1 MW. The oracle reports the three physical attributes by case. Copy data/boundaries.geojson and assets/turbine.glb unchanged. The [original dedication](../../../examples/assets/README.md) covers the generic model. Terrain services are unavailable in the offline condition.

## Frozen author data · SHA-256

- CREDITS.md 8e1d4f9f53a7a08e6a19da40166272eb774c8f95f2d915341d0f77467567d34f
- states.geojson d0df9ef075268b95afb70e6d8de794f019e21e40a5cd8cc82f8091bed902d71b
- turbine.glb b450fdaca84f4d2213d1ced5f360144d022c41acc95f928da7c45e1a063461cf
- turbines.geojson adc86492b335d410f5910f6d9d14555ad8100cd0fcd85601a27ce2aae4a1140f

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
