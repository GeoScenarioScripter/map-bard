# T13-july · Unseen in pilots

Retrieved 2026-12-28 UTC. See [credits and reuse terms](data/CREDITS.md). Send authors only the common brief, intent and data directory. The single-field revision is hypothetical and stays outside the source records.

## Download SHA-256

- [Yuma 27 ENE](https://www.ncei.noaa.gov/pub/data/uscrn/products/monthly01/CRNM0102-AZ_Yuma_27_ENE.txt) d9cc53336a2f4f0f289651060d115a1cf77120385b2bbc827cfe24cf13a19ba5
- [Tucson 11 W](https://www.ncei.noaa.gov/pub/data/uscrn/products/monthly01/CRNM0102-AZ_Tucson_11_W.txt) 09aad2450a7925eaf7a5308fd2c8c4b4e926116811e863a9b8dd05f9cdb9ae5c
- [Elgin 5 S](https://www.ncei.noaa.gov/pub/data/uscrn/products/monthly01/CRNM0102-AZ_Elgin_5_S.txt) 73bffce8c791a624c82ef5bd87e32533df005966cc79bcd58ff967de046602d8
- [Product definitions](https://www.ncei.noaa.gov/pub/data/uscrn/products/monthly01/readme.txt) a72edee66a86c7ea9568e8246c191e84206065f4fb4b6e82952f365b9777fd80

## Extraction and check

Select the three named Arizona files and monthly rows with LST_YRMO equal to 202207, 202307, 202407 or 202507. Keep station number, coordinates and P_MONTHLY_CALC from fields 1, 4, 5 and 10. Append the site label from each filename and prefix feature IDs with wban-. None of the selected rows has a missing total. Elgin's endpoint change is 115.3 − 140.6 = −25.3 mm. Revising the final observation to 65.3 gives −75.3 mm without affecting its maximum.

Run `python -B eval/audit.py` from the repository root to verify the frozen extracts, derived points, answer key and revision offline.

## Frozen SHA-256

- raw/july.csv f3b2a3dfdaf4d03ef4fd2cd598441bdc5984c04cd0c0ac44b3d773bc9802faff
- data/2022.geojson e5d09aa890f7bfb7ffade0a43bda19b63bc34657f89c228a1ed417f1f1c6a003
- data/2023.geojson 2b6a6a1cf1d12c38b3a1dab2caafaf6d098bd8b4e6b3c2a7b244f2a727deefb8
- data/2024.geojson afe046cf6e77aef11a366fa99cd7a44287ef0fd1afbd5026461045d51209d954
- data/2025.geojson 142a38a2b817e59d17c5fe08e0d321e66d438f2b06e2909c0fa91706509dd96d
- data/CREDITS.md 63d1b2c26e2d9f728880ed15f16928dfcf5b23c44046d8a33491abfac1f362a4
