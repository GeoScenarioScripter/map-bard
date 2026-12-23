# Evidence gallery · Moving out of California

This format 0.3 gallery reuses both GeoJSON files from
[migration-flows](../../../examples/projects/migration-flows/README.md#data-and-provenance).
The ACS source contains the 30 largest interstate estimates in the 2024 table.
The map, count and descending rank all use the same California origin filter.
Only seven destinations qualify. Arcs connect state centers of population.

- In `destinations`, open the heading or legend count, then the Texas
  estimate or margin in the prose or callout.
- In `nevada-rank`, open the rank in the prose. Nevada ranks second by
  estimate among these seven destinations. Its 90% margin of error overlaps
  the intervals for Arizona and Washington. The reader shows a possible
  range of 2–4 from overlapping intervals. This is a sensitivity check.
  It supplies no joint confidence level for the ranking.
- Expect one `RANK_UNCERTAINTY_OVERLAP` warning on `nevada-rank`.
  The reader includes all seven estimates and margins in that trace.

From the repository root after `pnpm -r build`:

```sh
node packages/cli/dist/bin.js --project fixtures/visual/gallery-evidence explain nevada-rank
node packages/cli/dist/bin.js --project fixtures/visual/gallery-evidence build --offline --out offline
```

Open `offline/index.html` in the fixture directory. Press Enter or Space
on an underlined figure to inspect its source. Escape closes the dialog.
The [revision test](../../m3-staleness/revisions.test.mjs) changes one
margin in a disposable copy and checks both reader surfaces and the range.
