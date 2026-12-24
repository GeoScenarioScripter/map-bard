# story.json calculations

Optional root `calculations` is an array. Each entry has unique `id`
(no whitespace, braces or pipes), `op` and the fields below.
Feature IDs use the declared key. Ref is `{sourceId,attribute}`.
Use the story filter shape. Calculation names are the string values of `op`.

```text
value          sourceId,featureId,attribute
change         beforeSourceId,afterSourceId,featureId,attribute
percent-change beforeSourceId,afterSourceId,featureId,attribute
ratio          featureId,numerator:Ref,denominator:Ref,unit,multiplier?:n
rank           sourceId,featureId,attribute,order:asc|desc,filter?:Filter,moeAttribute?
aggregate      sourceId,agg:count|sum|mean|median|min|max,attribute?,filter?:Filter,groupBy?
trend          featureId,attribute,minPeriods?:n,series:{snapshots:[{sourceId,date}]}|{sourceId,timestampAttribute}
```

Only count can omit attribute in aggregate. Sum needs an unnormalized ratio
quantity with `additive:true`. Attribute declarations also accept
`confidenceLevel` as a percent and, with denominator, `numerator:Ref`
and positive `multiplier`. Trend uses ordered dates, default 8 periods,
minimum 3. Change is after minus before.

In scene title, narration, annotation text or shared scale title insert
`{{bind:id}}`. Append options as `{{bind:id|field=value|precision=2|unit=true}}`. Choose one
available non-null field via `field=` followed by value (default), before,
after, change, percent, rank, moe or count. Optional `precision=0` through
`precision=4` and `unit=true` (default) or `unit=false`.
