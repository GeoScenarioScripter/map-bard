# MapBard world atlas

Ten stories, each told in four scenes. Start with Hurricane Beryl to follow a
storm in time, or open the Great Barrier Reef story to compare years yourself.

## Read the atlas

From the repository root, with Node 20+ and Corepack available, run

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm -r build
node examples/scripts/build-atlas.mjs
```

Open `out/atlas/index.html` in a WebGL2 browser. Keep the directory together.
You can read everything offline, including the evidence behind the numbers.
The builder requires a fresh destination. For another copy, pass a new directory
such as `node examples/scripts/build-atlas.mjs out/atlas-second`.

Use the arrows to browse the covers or choose **All stories**. Inside a story,
scroll to move through the scenes. Select an underlined figure to inspect its
source, inputs and calculation. Press Escape to close. On phones, scroll inside
a long card to reach the last chart row. Use the browser’s Back command to
return to the atlas.

To check the gallery in Chromium after building, run
`node examples/scripts/check-atlas.mjs`. It exercises the cover controls and
local links at four viewport widths, blocks network requests and saves
screenshots in `out/atlas-review/`. For a different build directory, pass
its path as the first argument. The [project checks](#adapt-a-story)
cover the interactive maps separately.

## Find a story

Each title goes to the source project. The scene links below open the full
story file so you can find the named scene and reuse its design.

| Place and period                     | Project                                                 | What to look for                                            |
| ------------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------- |
| Caribbean, 2024                      | [The storm that gathered twice](../projects/beryl/)     | Where Beryl regained strength before Texas                  |
| North Atlantic, August 2026          | [The last minutes of daylight](../projects/totality/)   | How the predicted duration of totality changed toward Spain |
| Great Barrier Reef, 2024–25          | [What the reef lost](../projects/coral-sea/)            | Which region lost the most hard coral cover                 |
| Brazil, 2024–25                      | [One state against the tide](../projects/forest-front/) | The exception to a regional fall in deforestation           |
| European Union, 2020 and 2025        | [A different solar map](../projects/sun-share/)         | Why a larger solar share can mean fewer terawatt-hours      |
| Myanmar, March–April 2025            | [The week the ground moved](../projects/mandalay/)      | Where recorded earthquakes clustered after the first shock  |
| Red Sea and southern Africa, 2023–24 | [The long way around](../projects/red-sea/)             | Why changes at the strait and the cape need not balance     |
| Eastern Africa, 2013 and 2023        | [Across the power gap](../projects/connected/)          | The different paths of neighbors near Lake Victoria         |
| Black Sea, September 2022            | [Beyond the Black Sea](../projects/grain-corridor/)     | Where records of early food shipments stop                  |
| East Asia, 2009 and 2023             | [A coastline of cranes](../projects/container-coast/)   | Ports whose traffic moved in opposite directions            |

## Sources and scene recipes

These projects use local snapshots. A source agency may revise its archive
after publication. Check the files in each project’s `data/` directory for
the actual inputs. The source links below require an internet connection.

### Follow a path

- **Beryl.** The [NOAA National Hurricane Center best track](https://ftp.nhc.noaa.gov/atcf/archive/2024/bal022024.dat.gz)
  supplies 57 distinct UTC fixes. Keep one position per timestamp and pair
  each line vertex with its time, as in [`crossing`](../projects/beryl/story.json).
  A [moving trail](../../skills/mapbard/motion.md) follows the storm center.
  Connecting segments interpolate between estimates. The track cannot show
  how far damaging winds extended.
- **Totality.** [Fred Espenak’s NASA path table](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2026Aug12Tpath.html)
  gives predicted limits and centerline conditions every two minutes from
  17:26 through 18:30 UT in this extract. Join the two limits in opposite
  directions to close a polygon. Overlay the centerline and time points as
  in [`path`](../projects/totality/story.json). The interpolated band cannot
  account for clouds or local terrain.

### Compare the same places

- **Coral cover.** The [AIMS reef condition report](https://www.aims.gov.au/sites/default/files/2025-08/Quick%20Look%20AIMS%20Annual%20GBR%20Report%202024-2025%206th%20August%202025.pdf)
  gives means for three regions. Symbols locate broad areas. Surveys ended
  before the full effects of 2025 bleaching were known. In
  [`compare`](../projects/coral-sea/story.json), pair a [swipe divider and linked bars](../../skills/mapbard/references/linked-views.md)
  on a common scale. Express the difference between percentages in percentage points.
- **Deforestation.** [INPE’s PRODES bulletin, table 2](https://www.gov.br/inpe/pt-br/assuntos/ultimas-noticias/20251015Nota_tcnica_EstimativaPRODES_2025.pdf)
  compares consolidated 2024 figures with the October 2025 estimate. Each
  reporting year runs August through July. Sum the nine state contributions
  within the Legal Amazon, then use [`exception`](../projects/forest-front/story.json)
  to compare earlier rings with later discs. State label points give no
  information about the location of individual clearings.
- **Solar generation.** For each EU member, divide `solar_electricity` by
  `electricity_generation` in the [Ember data distributed by Our World in Data](https://github.com/owid/energy-data)
  and multiply by 100. Both inputs are in TWh. The denominator excludes imports.
  Reuse the [same class breaks](../../skills/mapbard/techniques.md) across years,
  then contrast a share with its numerator in [`volume`](../projects/sun-share/story.json).
- **Electricity access.** Match ten countries by code in the World Bank’s
  [2013](https://api.worldbank.org/v2/country/all/indicator/EG.ELC.ACCS.ZS?format=json&date=2013&per_page=400)
  and [2023](https://api.worldbank.org/v2/country/all/indicator/EG.ELC.ACCS.ZS?format=json&date=2023&per_page=400)
  electricity access estimates for indicator `EG.ELC.ACCS.ZS`. Use the synchronized
  maps in [`lake`](../projects/connected/story.json) to pan both years together.
  National access shares cannot establish reliability or affordability.

### Count events and trace trade

- **Earthquakes.** The [USGS ComCat query](https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=2025-03-28&endtime=2025-04-04&minlatitude=18&maxlatitude=25&minlongitude=94&maxlongitude=98&minmagnitude=4&orderby=time-asc)
  selects magnitude 4 and above within 18–25° N, 94–98° E from March 28
  through April 3 UTC. Show epicenters first, then count the 39 events in
  35 km hexagons in [`cells`](../projects/mandalay/story.json). Height in
  the next scene repeats the count. Neither density nor timing establishes
  damage or an aftershock relationship.
- **Oil traffic.** [US EIA, table 1](https://www.eia.gov/international/content/analysis/special_topics/World_Oil_Transit_Chokepoints/)
  reports annual averages in million barrels per day, including the SUMED
  pipeline at Suez. Use [`balance`](../projects/red-sea/story.json) to bring
  distant gateways into one frame. Compare changes separately because one
  cargo may pass both Red Sea gates.
- **Grain shipments.** The [UN Joint Coordination Centre factsheet](https://www.un.org/sites/un2.un.org/files/12_september_2022_-_black_sea_grain_initiative_factsheet_final.pdf)
  gives rounded shares of total tonnage as of noon on September 12. Keep
  that denominator when filtering the 12 selected destinations in
  [`west`](../projects/grain-corridor/story.json). Odesa stands for three
  ports. Arcs show declared destinations. Neither sailing routes nor final
  consumers can be recovered from these shares.
- **Container ports.** The [Hong Kong Marine Department ranking](https://www.mardep.gov.hk/filemanager/en/share/fact/pdf/portstat_2_y_b5.pdf)
  dated May 16, 2024 lists throughput in thousands of twenty-foot equivalent
  units (TEU). Multiply by 1,000 and keep the seven East Asian ports in
  both top tens. Use [`shift`](../projects/container-coast/story.json) to
  animate columns on a fixed height scale. City markers represent entire
  port complexes. Throughput can include repeated handling of a container.

## Adapt a story

The geographic context comes from [public-domain Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)
vectors, clipped and simplified for each region. Most borders and waterways
use the 1:50 million series. Detailed coasts, rivers, reef outlines and
marine contours use the 1:10 million series where applicable. Graticules
mark regular longitude and latitude intervals. The [illustrated covers](covers.mjs)
project local data into circular windows with independent framing. Use the
legends inside each story for quantitative comparisons.

Copy a project and follow the [authoring guide](../../skills/mapbard/SKILL.md).
Declare source credits, units and stable identifiers in `mapbard.json`.
Put the scenes, shared scales and [evidence bindings](../../skills/mapbard/references/evidence-bindings.md)
in `story.json`. Compare the same locations across dates using their IDs
and coordinates. A pair of snapshots supports only a difference between dates.

For example, examine the southern reef calculation and check both viewport
sizes with Chromium installed. Run `lock` after changing the authored files.

```sh
node packages/cli/dist/bin.js --project examples/projects/coral-sea lock
node packages/cli/dist/bin.js --project examples/projects/coral-sea explain loss
node packages/cli/dist/bin.js --project examples/projects/coral-sea check --visual --network offline
```

The CLI maintains `mapbard.lock.json`. Review the captures under
`.mapbard-visual/captures/`, especially the chart and labels on phones.
To change the collection itself, edit [the edition list](editions.mjs)
and the corresponding [cover treatment](covers.mjs), then rebuild.
