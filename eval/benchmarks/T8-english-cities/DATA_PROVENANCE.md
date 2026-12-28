# T8-english-cities · Pilot-Calibrated

Retrieved 2026-12-24 UTC. [Sources, field definitions and reuse terms](data/CREDITS.md). Keep raw extracts, scripts, oracles, traps, provenance and synthetic mutations outside author inputs. Only the intent, common quality brief and data directory go to authors.

Run `python -B prepare.py` here with Python 3.12 and its standard library to verify the derived files against the frozen inputs offline. Add `--write` to rebuild. The single-field revision is a synthetic drift test, never a source observation.

## Health

[OHID download](https://fingertips.phe.org.uk/api/all_data/csv/by_indicator_id?indicator_ids=90810&area_type_id=402) SHA-256 7df88ce75b75772978305aa50427f64ed51ad8e4d3c93f45b4f4f9540ba791e4. [Indicator metadata](https://fingertips.phe.org.uk/api/indicator_metadata/csv/by_indicator_id?indicator_ids=90810) SHA-256 f41dffdd59974d3c224c30e9bfd775c45372a9cd09ef86c5e50da2707a33bea0. The [Fingertips release terms](https://fingertips.phe.org.uk/profile/child-health-profiles/data) provide the Open Government Licence except as stated. Retain the underlying HES rights notice and the [NHS England attribution for adapted information, §8](https://digital.nhs.uk/about-nhs-digital/terms-and-conditions). This sample contains only public OHID summary rates and confidence limits. No access to underlying NHS records is granted or required.

Filter indicator 90810 to area type UA, Persons, 0-18 yrs, 2022/23 and 2023/24 in the six authorities below. Preserve source order and only the columns in raw/admissions.csv. Divide the rate and both confidence limits per 100,000 by ten. Use an unweighted convenience sample of English cities outside London with data in both years. Do not generalize to England.

## Geography and environment

The points are analyst-selected sampling locations. For each longitude X and latitude Y, use the following GET requests, substituting the signed decimal values. City labels in filenames use the first word.

| Authority           | Code      |     X |     Y |
| ------------------- | --------- | ----: | ----: |
| Nottingham          | E06000018 | -1.15 | 52.95 |
| Bristol             | E06000023 | -2.59 | 51.45 |
| Manchester          | E08000003 | -2.24 | 53.48 |
| Newcastle upon Tyne | E08000021 | -1.61 | 54.97 |
| Birmingham          | E08000025 |  -1.9 | 52.48 |
| Leeds               | E08000035 | -1.55 |  53.8 |

- [NASA POWER request for Leeds](https://power.larc.nasa.gov/api/temporal/monthly/point?parameters=T2M&community=RE&longitude=-1.55&latitude=53.8&start=2022&end=2023&format=JSON). Use longitude=X and latitude=Y. Keep the response excluding variable timings in the top-level times member. Read T2M for 202207 and 202307. [NASA Earthdata reuse guidance](https://forum.earthdata.nasa.gov/viewtopic.php?t=6540). No use restrictions were marked in the MERRA-2 POWER responses.
- [Forest Research request for Leeds](https://services2.arcgis.com/mHXjwgl3OARRqqD4/ArcGIS/rest/services/UK_Ward_Canopy_Cover/FeatureServer/0/query?geometry=-1.55,53.8&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json). Use geometry=X,Y. Save the sole intersecting feature’s attributes from the [UK Ward Canopy Cover service](https://services2.arcgis.com/mHXjwgl3OARRqqD4/ArcGIS/rest/services/UK_Ward_Canopy_Cover/FeatureServer/0). [OGL v3](https://www.data.gov.uk/dataset/43ca8e70-6cba-47a1-b3a8-c6b318862610/uk-ward-canopy-cover). Treat Manchester’s survey year 0 as unavailable. Both waves use the same selected ward estimate.

## Check arithmetic

Match by authority code. Leeds gives 15.63 − 17.48 = −1.85 °C and (75.7875134658171 − 52.0879024475831) / 10 ≈ 2.37 more admissions per 10,000. The revised temperature changes the first difference to +1.15 °C. No admission counts or survey results are changed.

## Frozen author data · SHA-256

- 2022.geojson d048d94c7320789d25c682fbd0e9b8ad96dc6d8aab22ca6bd4c2cbc6b014ba2c
- 2023.geojson 344956d8deca85d575f15b1f359cad0f94bbd117d939276e55390adaef0b5489
- CREDITS.md 7aea6417938c2887a97c146d2455553eb5b46924e22c82a913b227801506ee40

## Frozen extracts · SHA-256

- admissions.csv b5de756c11d92e60c965f36b50888d80ada3b02ac185dd38b7134f07a6db4d12
- Birmingham-temp.json 088fa6fc2ab2a35bd747dd78bfe555e3a4ace08d03a7dbda429d95068d30eacd
- Birmingham.json 8a1b6a9d81d69893e162ada27b255c47349ad79ca856e1c273be312419e55943
- Bristol-temp.json f5cffa27084f8c1f3d7a45821c2ef38c9b1e21b7e084d52e50be6c9c40d1c426
- Bristol.json 9b08aa5f96309182876eb425ada77d6ddba5f363b6d309dd24165c1aa38e58c6
- Leeds-temp.json cd50e104d72534fee5e5fe251175246d1672cf0967979d2d9206256c01dad771
- Leeds.json 46277591115e010eabd86fb44a7019e9347493b005bec7a9782521b5849d17d0
- Manchester-temp.json 4aec08de4b2d808ed2f23f5f7fc211d2a938d55a54f53bb09e21b058af992031
- Manchester.json a2edb2e348f5cacdf235b7bd67966fc6655df05834e5e61282741de11ffe45af
- Newcastle-temp.json 1eb02d09b276dc3cc493ad9722b2602883c909c9760d79dcc7ae27ba2916b926
- Newcastle.json 83eb9225850a86b473217990ef05a76ec1324e68c9b191e8feb4faa70f213bfe
- Nottingham-temp.json a9e34f4b0b58a9a50683fdb52c4e927dcfe1e45df275bbda8bfcd895042fa2f0
- Nottingham.json 5f0310b289d502d61a30fdbc76e4806e9090a0b624ab97feef6c92ca0d8cf64a
