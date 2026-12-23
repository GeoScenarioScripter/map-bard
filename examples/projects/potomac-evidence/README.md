# Two October days on the Potomac · Evidence edition

The [atlas](.) and [night](../potomac-night-evidence/) editions share a
format 0.3 story and the original [Potomac](../potomac/) observations,
local context layers and photograph. The [acquisition record](../first-slice/source/README.md)
documents the sources. Both editions keep the five-scene flight, particles,
change columns, swipe map and linked bars.

Select an underlined number in a heading, paragraph or map label to open
its local record. In “A year later at Point of Rocks”, select the signed
change to compare the two USGS daily means, see the subtraction and check
station qualifications. The next scene lets you compare every station
on the same scale. The map rounds changes to whole percentages and the
narration shows one decimal place.

Dates refer to station-local Eastern time. The measurements describe
separate catchments with regulation, hydropower or diversion effects.
Discharge at successive gauges cannot be added. Particle motion is
illustrative and the photograph provides geographic context only.

From the repository root after `pnpm -r build`:

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac-evidence explain point-of-rocks-change
node packages/cli/dist/bin.js --project examples/projects/potomac-evidence build --offline --out offline
```

Open `offline/index.html` in the project directory. After a source revision,
review units and qualifications, run `mapbard lock` in the project directory,
then rebuild. Review the surrounding prose as well as the bound numbers.
The [revision tests](../../../fixtures/m3-staleness/revisions.test.mjs)
exercise this process in temporary copies.
