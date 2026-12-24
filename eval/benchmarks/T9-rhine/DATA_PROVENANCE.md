# T9-rhine · Held out

Retrieved 2026-12-24 UTC. [Sources, field definitions and reuse terms](data/CREDITS.md). Keep raw extracts, scripts, oracles, traps, provenance and synthetic mutations outside author inputs. Only the intent, common quality brief and data directory go to authors.

Run `python -B prepare.py` here with Python 3.12 and its standard library to verify the derived files against the frozen inputs offline. Add `--write` to rebuild. The single-field revision is a synthetic drift test, never a source observation.

## Observations

Destatis, Fachserie 8 Reihe 4. Both title pages allow credited reproduction and distribution of excerpts.

- [June 2017, corrected report](https://www.statistischebibliothek.de/mir/servlets/MCRFileNodeServlet/DEHeft_derivate_00033264/2080400171064_Korr23112017.pdf) SHA-256 33fce2114866fb488bc4bbdff0d6da75f68fe796a1ec2618e11fb4e4aaef5cb6
- [September 2017, updated report](https://www.statistischebibliothek.de/mir/servlets/MCRFileNodeServlet/DEHeft_derivate_00034839/2080400171094_akt24012018.pdf) SHA-256 6b59a298a60fe0249641ecff9259c680f3d13107d7058eb3b226acb2b658685f

Transcribe table 4.3, page 30, sections 521, 522, 531 and 532. Use the first quantity after length, all vessel categories in thousands of tonnes. Convert decimal commas to points. These four contiguous sections lead down the German Rhine to the Dutch border. Both periods have 30 days. Section freight takes the place of the proposed gauge measurements. These reports do not measure flows through the Waal or individual locks.

## Geometry and dimensions

- [Natural Earth 1:10m rivers 5.0.0](https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_lake_centerlines.zip) SHA-256 ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38. [Public domain](https://www.naturalearthdata.com/about/terms-of-use/). Extract the shapefile’s one-based record 987 and retain zero-based vertices 27 to 243 inclusive. Snap the approximate reference points (8.45, 49.50), (7.90, 49.97), (7.00, 50.82), (6.69, 51.525), (6.10, 51.84) to vertices 27, 63, 122, 211 and 243. These breakpoints are analyst approximations. Round coordinates to six decimals. The script computes normalized distances and nearest vertices to section midpoints along the drawn line. It preserves the official lengths separately in the raw table.
- [GDWS Münster](https://www.elwis.de/DE/Service/Daten-und-Fakten/Technische-Daten/GDWS-Muenster.pdf?__blob=publicationFile&v=1) SHA-256 4582b2722dcaecd54ab1518220bfe9575635e36f467d58fc37d98fc70bbed54e. The [WSV reuse terms](https://www.elwis.de/DE/Service/Haftungsausschluss-und-Nutzungsbedingungen/Haftungsausschluss-und-Nutzungsbedingungen-page?nn=6a4b47aa7b450d32c451536d) require unchanged information with www.elwis.de credit. Transcribe the technical dimensions from the row for Schleuse Duisburg-Meiderich unchanged. Use the 2003 reference condition, with no claim of present-day navigability. The diagram in model.py is original, CC0-1.0. One-metre outlines and a 0.1 m datum slab are graphic elements. The model’s outer bounds are larger than the clear opening.
- [Wikidata Q2239492, revision 1924711873](https://www.wikidata.org/wiki/Special:EntityData/Q2239492.json?revision=1924711873), P625 under [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). The retrieved unversioned JSON at that revision had SHA-256 0fe359cefbc71d6b7352a11f321005c72366af02df9ce25c0c53753194c2568d.

## Check arithmetic

Subtract June tonnage from September tonnage, then divide by 30. For the last section, (12,360.7 − 12,979.9) × 1,000 / 30 = −20,640 t/day. The test adds 30,000 t/day to the September mean, so the difference becomes +9,360 t/day.

## Frozen author data · SHA-256

- 2017-06.geojson 8364cacedd5445c2012e3572717fb431cda2e5b70d44b79f54199292751a27a5
- 2017-09.geojson 416b456e35a174eac6a5fe1cdb5b3d2a34bb724745367c0b72db63b5c826b8c9
- chamber.glb e0281cbd4a6248db0355d970597d30eeca2ac2e0932a36d9ca51349759334f35
- CREDITS.md b3fc47de8ea80b81eccca5206da92e6c41653366eb46c1b2a18358d386b11abd
- lock.geojson 79e7947a3f6ac0b7d3cb9be024c94ac4e80dbb0c1f092f02c1322cdfb185a163
- river.geojson 2a635602c3112ff6cf32263193640da047335883730ab5cf7509cc59e6f23c0a

## Frozen extracts · SHA-256

- freight.csv aef20386a7b2961e0508afa02824df118e1c3abc1e0f7c7281042eee3e963d56
- lock.csv b815fbd30cc566a8211fe0b11767a5456e4e083a1737c4e78d6ea82491bd8ebf
- rhine.csv 94ec84d0ca037316bd9bf04ef2d9b709acac5190f4702ed541f45ca5c854f3b9
