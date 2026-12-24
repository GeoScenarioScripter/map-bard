# T2-migration · Development

[Sources, field definitions and reuse terms](data/CREDITS.md)

At de1f478 copy examples/projects/migration-flows/data/acs-2024-top-state-flows.geojson and census-2024-states-context.geojson unchanged. Its README and scripts/make-data.mjs document the 2026-11-04 source retrieval and workbook extraction.

Sort point estimates descending, using one-based ranks. Each marginal interval uses movers ± movers_moe. California to Nevada gives 53,289 ± 6,970 = [46,319, 60,259]. California to Arizona gives [45,493, 59,273]. Overlap cautions against categorical ordering. It is not a pairwise significance test.

## Frozen author data · SHA-256

- CREDITS.md 3ae8cbeb43f8bfd9f718a7356b825ae7e2b5f6442596e1e9f08f969c335aff25
- flows.geojson 209ff4195071c03422528a481e78aab61c5280d57b0a96636d43baa1ffac5665
- states.geojson 9227c9ee590815d9b232afe19ec155b961e648921bdac9d137196f70dfad8c24

The hidden revision is a synthetic single-field change for drift testing only. It is not an agency correction.
