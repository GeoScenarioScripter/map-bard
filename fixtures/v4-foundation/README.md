# V4 foundation fixture

This locked 0.2 project exercises the compiler and player before public V4
publication opens. The [compiled reference](compiled.expected.json) is the
0.6.0 candidate expected by the [core test](../../packages/core/src/compile/v4-foundation.test.ts)
and consumed by the [renderer test](../../packages/renderer/player/v4-foundation.test.ts).
Only the internal resolver builds this candidate. The normal CLI should
report seven pending capabilities through Wave 3.1.

| Scene    | Views                               | What to check                                                                  |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| `swipe`  | Swipe and grouped bars              | Opening chapter. Point of Rocks comes first in the chart.                      |
| `synced` | Two synchronized maps               | No chart host. Reusing a source gives it a new scene-specific layer ID.        |
| `slope`  | Two endpoints                       | No comparison host in a standalone publication.                                |
| `trials` | Three small multiples and sparkline | Second chapter. Trials run in reverse order, with a zero and an exact decimal. |

The first three scenes reuse the [Potomac example](../../examples/projects/potomac/README.md)
and its USGS attribution. The 2025 features are reversed to expose row-index joins.
These are approved station-local daily means for two separate days. The dates
do not establish a trend. Keep the qualifications from both sources visible.

The last scene reuses the [synthetic mass tests](../../packages/core/src/compile/views.test.ts).
It uses the property `site` as its feature ID, so the correct target is `Site A`
even though the raw GeoJSON ID is `__proto__`. These are test values only.

After a recursive build, run `corepack pnpm exec vitest run packages/core/src/compile/v4-foundation.test.ts packages/renderer/player/v4-foundation.test.ts`
from the repository root. The core test also checks split with the chapter
markers removed. The two expected phone text warnings keep the full chart
and qualifications available for layout testing.
