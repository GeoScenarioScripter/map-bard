# T7-timorion · Pilot-Calibrated

Retrieved 2026-12-24 UTC. [Sources, field definitions and reuse terms](data/CREDITS.md). Keep raw extracts, scripts, oracles, traps, provenance and synthetic mutations outside author inputs. Only the intent, common quality brief and data directory go to authors.

Run `python -B prepare.py` here with Python 3.12 and its standard library to verify the derived files against the frozen inputs offline. Add `--write` to rebuild. The single-field revision is a synthetic drift test, never a source observation.

## Source and extraction

The [WGMS 2026-02-10 ZIP](https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip) has SHA-256 60e925b5ad7e319df6742790f02fa14b6012bea49a75b4c6a04b8f50ac30d612. [WGMS permits reuse under CC BY 4.0](https://wgms.ch/data-exploration/) with database and original-source credit. The credit file names the investigator and agency. The raw rows retain the annual report references.

Use UTF-8 CSV with headers. Select id 1282 in data/glacier.csv. In data/mass_balance.csv keep glacier_id 1282 and years 2006 through 2020 inclusive, retaining all columns and source order. The 15-year window was selected for internal gaps bounded by observations. Two absent years become nulls. Annual balances in the archive are metres of water equivalent according to datapackage.json. Multiply by 1,000 to obtain integral millimetres. Use a fixed January 1 index because measurement dates are missing for some years. Four map files duplicate selected rows under a stable glacier ID. For these negative readings only, add loss_mm as −balance_mm. The linked display uses positive magnitudes. All calculations on the full series use signed balances.

## Check arithmetic

Subtracting −960 from −695 gives +265 mm w.e. across endpoints. For the trend, take each pair of observed years once and divide the later balance minus the earlier by elapsed calendar days. Preserve leap days and gaps. Sorting the 78 slopes gives middle values −0.058271411810715684 and −0.033607169529499624. Average them. The synthetic revision affects the full series only, outside the four displayed years. Its two central slopes are 0.02190580503833516 and 0.023956194387405885.

## Frozen author data · SHA-256

- 2006.geojson 3feb3068ca3a6de54a68a57efedb8f434b764f034c1f7f8836b6ca5c4e7e536b
- 2010.geojson 0d78054c69fe82cd7e06cf89a7cf458d15ddfd997e5d0af887d93870b4c13ad1
- 2014.geojson 4a95d231c50a011cf52d1a2d3853384b14409a444f4a6d5cfcc4315fe2d71b24
- 2020.geojson b2123275665f8af96abdec5d1ddd374c1c3914795902a570361eccf93948dcbf
- CREDITS.md 38d1ab08ea9995b3265611180f49d91529e31659fc9258bff1da78a849c71016
- series.geojson 993db4fbc3dd0d9055d5a07643f77f157affac5d0ff456385c4e72010674b13b

## Frozen extracts · SHA-256

- glacier.csv 6a0d021714c2d21b384c37188939731080a753e72a8261052d0b1ea54f9f6583
- mass_balance.csv 4e585789d70c4bb4095b56dbc85e65fe942f81130d6b1c4dcf0ef406e1fca2e4
