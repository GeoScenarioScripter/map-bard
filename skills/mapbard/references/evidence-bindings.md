<!-- mapbard:begin evidence -->

# Bind figures to observations

Use format 0.3.0 in both authored files. Start with `mapbard init story --format 0.3.0` or copy a locked 0.2.0 project with `mapbard migrate old story --to 0.3.0`. Review `migration-report.json` and replace literal measurements yourself. Migration preserves prose.

## Work from a named observation

Run `mapbard inspect` and check the raw file and its documentation. Declare units, measurement levels, dates, identifiers, source qualifications and attribution. Join by the declared feature key. Matching across sources requires the same feature ID, stable coordinates, a common unique identifier with the same typed value, and compatible measurements. Never use row position.

For the [two-day comparison](linked-views.md), migrate the example to 0.3.0 and add this property at the root of `story.json`. Adapt every ID to your project.

```json
{
  "calculations": [
    {
      "id": "rocks",
      "op": "change",
      "beforeSourceId": "first",
      "afterSourceId": "second",
      "featureId": "USGS-01638500",
      "attribute": "daily_mean_discharge"
    }
  ]
}
```

An example narration is “At Point of Rocks the daily mean went from {{bind:rocks|field=before}} to {{bind:rocks|field=after}}. The signed change was {{bind:rocks|precision=0}}.” Keep the dates, station-local time basis and flow qualifications visible. Describe a difference between two dates without implying a trend.

Use `{{bind:id}}` in scene `title`, `narration`, `annotations[].text` or `sharedScales[].title`. Options are `field=value|before|after|change|percent|rank|moe|count` (choose one available numeric field), `precision=0` through `4` and `unit=true` or `false`. The default shows the result value and its unit. Suppress a unit only if the surrounding text supplies it unambiguously. Keep digits and signs outside the token separate from the rendered figure. A null field cannot be bound.

## Choose a calculation

Every declaration needs a unique `id` without whitespace, braces or pipes. Check `mapbard schema story.json --format 0.3.0` for the exact fields.

- **value** uses `sourceId`, `featureId` and `attribute` for one measured quantity.
- **change** and **percent-change** use the pair above. Signed change is after minus before. The percent uses the absolute baseline and requires a ratio scale and a nonzero baseline for a numeric result.
- **ratio** uses `featureId`, a `numerator` and a `denominator` each containing `sourceId` and `attribute`, a result `unit` and an optional positive `multiplier`. For a normalized polygon attribute, also declare its arithmetic on the resource itself, including the denominator unit and multiplier for a scaled rate.
- **rank** uses the value fields plus `order` (`asc` or `desc`), optional `filter` and `moeAttribute`. Report ties and possible ranks when uncertainty overlaps. Verify the confidence level from the source.
- **aggregate** uses `sourceId`, `agg` (count, sum, mean, median, min or max), `attribute` (optional for count), optional `filter` and `groupBy`. A sum requires an unnormalized ratio attribute with `additive: true`. Bind the overall scalar. Review grouped summaries and missing counts in the trace.
- **trend** uses `attribute`, `featureId` and `series`. Supply ordered `snapshots` with source IDs and dates, or `sourceId` and `timestampAttribute` for uniquely keyed rows with a repeated entity identifier. The result is the median pairwise slope per elapsed day. Document why the period is representative. The default minimum is eight valid periods, with a floor of three for `minPeriods` and a maximum of 2,048 valid observations.

## Verify before publishing

Run `mapbard lock` after edits. Run `mapbard --json explain rocks` and inspect the formula, observations, units, full SHA-256 hashes, uncertainty and qualifications. Raise `--limit` for long input lists if `truncated` is true. Unused calculations stay in the lock. Only bound calculations are published. Open each figure in preview with Enter or Space, review its offline trace and close with Escape. Check that focus returns to the figure.

For `COMPUTATION_STALE`, inspect changes before refreshing. For `BINDING_UNRESOLVED`, check the ID, field, options and missing values. Replace matching literal measurements flagged by `CLAIM_NUMBER_UNBOUND` with bindings. A `CLAIM_NUMBER_CONTRADICTED` error blocks publication. Correct the claim against the data or remove it.

<!-- mapbard:end evidence -->
