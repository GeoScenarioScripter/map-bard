# T7-timorion · Held out

Retrieved 2026-12-24 UTC. [Sources, field definitions and reuse terms](data/CREDITS.md). Keep raw extracts, scripts, oracles, traps, provenance and synthetic mutations outside author inputs. Only the intent, common quality brief and data directory go to authors.

Run `python -B prepare.py` here with Python 3.12 and its standard library to verify the derived files against the frozen inputs offline. Add `--write` to rebuild. The single-field revision is a synthetic drift test, never a source observation.

## Source and extraction

The [WGMS 2026-02-10 ZIP](https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip) has SHA-256 60e925b5ad7e319df6742790f02fa14b6012bea49a75b4c6a04b8f50ac30d612. [WGMS permits reuse under CC BY 4.0](https://wgms.ch/data-exploration/) with database and original-source credit. The credit file names the investigator and agency. The raw rows retain the annual report references.

Use UTF-8 CSV with headers. Select id 1282 in data/glacier.csv. In data/mass_balance.csv keep glacier_id 1282 and years 2006 through 2020 inclusive, retaining all columns and source order. The 15-year window was selected for internal gaps bounded by observations. Two absent years become nulls. Annual balances in the archive are metres of water equivalent according to datapackage.json. Multiply by 1,000 to obtain integral millimetres. Use a fixed January 1 index because measurement dates are missing for some years. Four map files duplicate selected rows under a stable glacier ID.

## Check arithmetic

Subtracting −960 from −695 gives +265 mm w.e. across endpoints. For the trend, take each pair of observed years once and divide the later balance minus the earlier by elapsed calendar days. Preserve leap days and gaps. Sorting the 78 slopes gives middle values −0.058271411810715684 and −0.033607169529499624. Average them. The synthetic revision affects the full series only, outside the four displayed years. Its two central slopes are 0.02190580503833516 and 0.023956194387405885.

## Frozen author data · SHA-256

- 2006.geojson f7c84cbbc417d882d9ca0e6a30d3715ed5c85c13e04202176446cac59891183c
- 2010.geojson 1bfb9e98800c9797c19db0ff75188bfe1b31baaaacefb5bdedde00371862cdc4
- 2014.geojson 6327b5d0c0e20830b7bf57f5abd2d5767c0c66efeb9185aa1070edf3f426bbe7
- 2020.geojson 56ff6cb2a9bb7d7ddfb25e9bbcc1738fcf2f2b7c2ddb6f2583af6bd448e4d380
- CREDITS.md 9a15c959954c74661e74c1cf726107e60060acfd76022a63f0d73701d6a8e8ae
- series.geojson 993db4fbc3dd0d9055d5a07643f77f157affac5d0ff456385c4e72010674b13b

## Frozen extracts · SHA-256

- glacier.csv 6a0d021714c2d21b384c37188939731080a753e72a8261052d0b1ea54f9f6583
- mass_balance.csv 4e585789d70c4bb4095b56dbc85e65fe942f81130d6b1c4dcf0ef406e1fca2e4
