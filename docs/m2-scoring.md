# M2 — Potomac scoring sheets

## V4 review — Wave 4.2

On 2026-12-22 the owner scored [Atlas](../examples/projects/potomac/README.md)
and [Night](../examples/projects/potomac-night/README.md) **88/100 each**,
matching V3 and three points above the target. The owner supplied totals
only. Dashes mark unreported category scores.

After building, run these commands in separate terminals and open each
printed address. Review both wide and phone layouts with live terrain.

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac preview --port 4241
node packages/cli/dist/bin.js --project examples/projects/potomac-night preview --port 4242
```

1. Follow the river through the 2025 transition. In “How much changed here?”,
   find Point of Rocks and compare both daily means without scrolling back.
   Drag the divider across the gauge. Check that the chart keeps both dates.
2. Tab to another station and press Enter. Clear with Escape. Focus the
   divider and try Home and End. On a touch screen, tap a different station.
   Check that the map identifies the same gauge each time.
3. Scroll within the phone card for the source notes. Continue to Little
   Falls, then return to the chart and check that the earlier pin is gone.

| Area                         |  Points | What to look for                                                                                  | Atlas | Night |
| ---------------------------- | ------: | ------------------------------------------------------------------------------------------------- | ----: | ----: |
| Sense of place               |      15 | Can you locate the gauges and follow the river from Hancock to Little Falls?                      |     — |     — |
| Encoding clarity and honesty |      20 | Are both dates, units, the common scale and the limits of two observations clear?                 |     — |     — |
| Motion and camera            |      15 | Check the flight, shrinking columns, pause, reduced motion and transition into the top-down view. |     — |     — |
| Attention and annotation     |      15 | Does a pinned station stay easy to find as the divider passes over it?                            |     — |     — |
| Typography and layout        |      15 | Can you read all six values, date labels, source notes and credits on both widths?                |     — |     — |
| Depth and atmosphere         |      10 | Check the live terrain, flow dots and distinction between earlier and later columns.              |     — |     — |
| Performance and polish       |      10 | Check loading, scroll, drag, keyboard focus, touch and the fallback when tiles fail.              |     — |     — |
| **Total**                    | **100** | **Target ≥ 85 per variant**                                                                       |    88 |    88 |

### V4 named defects and retest

- The owner found it hard to tell that the divider in “How much changed
  here?” could be dragged. The line now has a wider contrasting edge and a
  handle labelled “← Drag →”. Check both endpoints and the midpoint.
- The owner reported an unnecessary scrollbar beside the illustration.
  The Atlas card scrolled by one pixel at 1440 × 900. Space around the
  chart now accommodates the last line without scrolling. On short screens
  scroll within the card to reach the station qualifications.

After refreshing both previews, the owner confirmed both issues resolved
and kept **88/100 for each theme**. The [technical review](m2-v4/4.2A.md)
tracks the remaining acceptance checks.

## V3 review — Wave 4.2 (accepted 2026-12-21)

The owner accepted [atlas](../examples/projects/potomac/README.md)
and [night](../examples/projects/potomac-night/README.md) at **88/100 each**.
Both scored five points above the 83-point target and two points above
their V2 scores of 86. The owner supplied totals only and named no
defects. Dashes indicate unreported category scores.

| Area                         |  Points | What to look for                                                                                                       |  Atlas |  Night |
| ---------------------------- | ------: | ---------------------------------------------------------------------------------------------------------------------- | -----: | -----: |
| Sense of place               |      15 | Can you follow the river from Hancock to Little Falls and locate each gauge?                                           |      — |      — |
| Encoding clarity and honesty |      20 | Do dot density and column height tell the same story? Are units, dates, qualifications and the meaning of speed clear? |      — |      — |
| Motion and camera            |      15 | Check travel along the river, the 2025 transition, pause and reduced motion.                                           |      — |      — |
| Attention and annotation     |      15 | Can you read the three gauge values and the changes without losing sight of their locations?                           |      — |      — |
| Typography and layout        |      15 | Check the photograph, legend, callouts and narration on wide and narrow screens.                                       |      — |      — |
| Depth and atmosphere         |      10 | In the live view, do dots follow terrain and do old and new column heights remain distinguishable?                     |      — |      — |
| Performance and polish       |      10 | Check scrolling, zoom, loading and the unavailable-basemap experience.                                                 |      — |      — |
| **Total**                    | **100** | **Target ≥ 83 for each variant**                                                                                       | **88** | **88** |

Build the workspace first. Run each command from the repository root and
open the local preview address it prints. Scroll through the first two
scenes on desktop and phone, then check that the last two scenes are
quiet. Try pausing during the comparison. Confirm that the text explains
the limits of two daily observations.

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac preview
node packages/cli/dist/bin.js --project examples/projects/potomac-night preview
```

The [Allegheny Front comparison](../examples/projects/allegheny-front/README.md)
has a separate visual and performance review. Check the same ground scale
at each site and the 100 m reference ring. The Potomac rubric applies to
the two river variants only.

## V2 review — step 5.4 (prepared 2026-11-08)

The owner scored both variants on 2026-11-09: **86/100 each**, exceeding
the V2 target of **≥ 80/100 each**. The seven scores were supplied directly
by the owner, identically for light (atlas) and dark (night). No additional
defects were named. V1 scores remain below as historical evidence.

Use the preview commands below after building. Review both desktop and
phone widths, scroll through each scene, and check reduced motion. Offline
goldens cannot establish terrain placement: inspect the online 2024 scene
at p = 0.5 and the 2025 scene at p = 1 as well.

| Area (points)                     | V2 review focus                                                               | Atlas  | Night  |
| --------------------------------- | ----------------------------------------------------------------------------- | ------ | ------ |
| Sense of place (15)               | Basemap, terrain contact at column bases, readable context                    | 13     | 13     |
| Encoding clarity and honesty (20) | Shared zero-based height scale; 2024 ghosts versus 2025 solids; change labels | 18     | 18     |
| Motion and camera (15)            | Downstream growth, shrinking columns, orbit and pull-back; reduced motion     | 13     | 13     |
| Attention and annotation (15)     | Column-top labels and legibility during flights                               | 11     | 11     |
| Typography and layout (15)        | Phone rail, legend, narration and small overview columns                      | 14     | 14     |
| Depth and atmosphere (10)         | Useful pitched views, terrain and ghost contrast                              | 9      | 9      |
| Performance and polish (10)       | Loading, smooth interaction and failed-network behavior                       | 8      | 8      |
| **Total (100)**                   | **Target ≥ 80 for each variant**                                              | **86** | **86** |

### V2 named gaps — review fixes (2026-11-08)

The owner confirmed this recorded list as the defect list and requested
step 5.5 preparation. Scores were pending at that review; the owner's
2026-11-09 V2 scores are recorded above. The initial technical findings
below are retained, with the subsequent performance result following them.

- **Faint ghosts:** use theme foreground at 45% opacity, with the same
  legend key. Inspected night offline/stub/live captures show the before
  columns more clearly.
- **Small phone columns:** double the common display height to 60,000 m
  for 23,600 ft³/s, use 2.6 km footprints and a closer comparison camera.
  Both periods retain the same zero-based scale and every observed value.
  Very small after values remain proportionately small; they are labelled.
- **Flight occlusions:** widen the river flight, return through a wide
  north-up view, and start the closing pull-back with all gauges in view.
  Both final Linux offline and unavailable sweeps have zero findings (24
  captures, 134 flight samples per variant), including the taller fallback
  notice. All 90 affected golden images match exactly. See the execution
  plan for the complete validation record.
- **Live idle checks:** an earlier night sweep recorded two 15 s timeouts
  (2024 desktop p = 0.65 and phone p = 0.55) and a scope phone overlap.
  After the final framing changes, with Docker stopped and captures run
  serially, night passes all 24 captures and 134 flight samples with zero
  findings. Atlas has no overlaps but retains one 15 s idle timeout at
  2024 phone p = 0.55. That gap prompted the 2026-11-09 idle investigation
  in [the execution plan](m2-visual.md#54-idle-and-performance-follow-up-2026-11-09). The timeout is unchanged;
  complete-looking screenshots were never counted as successful idle checks.
- **Initial software performance:** skip symbol projection while no callouts
  are visible. The new `scripts/morph-probe.mjs` runs the production adapter
  with 1,000 explicitly synthetic columns, reporting frame intervals and
  feature-state update cost separately. With Docker stopped, the final
  default-WebGL run still selected SwiftShader: morph p99 33.4 ms desktop /
  16.8 ms phone, update p95 0.6 / 0.3 ms. The final night story measured
  50.1 / 16.8 ms. This does not meet the 16.7 ms desktop target or establish
  real-device performance. The previously missing probe is now run.

The owner review and reference-laptop performance target are now satisfied.
The execution plan records the live verification and release preparation.

### Hardware performance follow-up (2026-11-09)

The earlier default-WebGL runs selected bundled Chromium's SwiftShader,
despite omitting software-renderer flags. Selecting installed Chrome via
`MAPBARD_CHROME_PATH` uses the host's Intel Arc 140V GPU (16 GB), Direct3D11,
driver 32.0.101.8860. Chrome is 156.0.8078.80. The default-path probes ran
serially, with Docker stopped, at 1440 × 900 and 390 × 844, device scale 1.

| Probe                        | Desktop p99 | Phone-size p99 |    Target |
| ---------------------------- | ----------: | -------------: | --------: |
| Potomac atlas, offline       |      8.5 ms |         8.6 ms | ≤ 16.7 ms |
| Potomac night, offline       |     16.7 ms |        16.6 ms | ≤ 16.7 ms |
| Synthetic 1,000-column morph |      8.5 ms |         8.5 ms | ≤ 16.7 ms |

Morph update cost p95 is 0.5 ms at both sizes; 179 map renders were observed
in each 180-frame run. These meet the plan's frame-probe target on this laptop.
Phone size is viewport emulation on the same GPU, not a physical-phone test.
The previous software results remain valid measurements of SwiftShader.
Frame intervals include rendering and scheduling, not just main-thread cost.
Both probes now record browser version and actual WebGL renderer.

Reproduce from the repository root, after building the packages:

```powershell
$env:MAPBARD_CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node packages/cli/dist/bin.js --project examples/projects/potomac build --offline --out out/close-offline
node scripts/frame-probe.mjs examples/projects/potomac/out/close-offline
node scripts/frame-probe.mjs examples/projects/potomac/out/close-offline 390 844
# Repeat the build and frame commands with potomac-night.
node scripts/morph-probe.mjs out/v2-close/morph-hardware
Remove-Item Env:MAPBARD_CHROME_PATH
```

Local raw reports: `out/close-{atlas,night}-frames-{desktop,phone}.json`
and `out/v2-close/morph-hardware/report.json`. Hardware performance does
not supply the owner's visual scores or permission to publish.

## V1 review (historical)

Prepared 2026-10-23 for step 4.3 of [m2-visual.md](m2-visual.md). The owner
scores each variant against the [quality bar](visual-engine.md#quality-bar);
the target is **≥ 75** for each. Defects the owner names are fixed before
step 4.4 (L), and the scores go in [STATUS.md](STATUS.md). The same sheets,
with the captures and a score field per area, are on a private page for the
owner: <https://claude.ai/artifact/VCucYZWxTmuzEFApeNBkWM>.

The two variants share their data, media, story text and motion, so most of
the evidence is shared. Each sheet below lists only what differs.

## How to look at the stories

From the repository root after `corepack pnpm -r build`:

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac preview --open
node packages/cli/dist/bin.js --project examples/projects/potomac-night preview --open
```

To regenerate the evidence (contact sheet, captures and `report.json` land in
`<project>/.mapbard-visual/captures/`):

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac check --visual --network live
node packages/cli/dist/bin.js --project examples/projects/potomac check --visual --frames
```

Run one `check --visual` at a time. Two runs side by side on this machine
made the map miss the 15 s idle timeout during the 2024 flight (1 error at
stub for night, 2 at live for each variant); each run alone passed.

## Shared evidence

Collected 2026-10-23 on Windows 11 (headless Chromium, SwiftShader), commit
`0e806d0`.

| Check                                   | Atlas                                      | Night                       |
| --------------------------------------- | ------------------------------------------ | --------------------------- |
| `check` (critic)                        | clean                                      | clean                       |
| `check --visual` errors, stub           | 0                                          | 0                           |
| … offline                               | 0                                          | 0                           |
| … unavailable (every tile host fails)   | 0                                          | 0                           |
| … live (OpenFreeMap, Mapterhorn)        | 0                                          | 0                           |
| Rest findings (24 captures)             | 0 at every network                         | 0 at every network          |
| Flight warnings (98 sweep samples)      | 8 stub/live, 6 offline, 7 unavailable      | same                        |
| Callout findings at any sample          | 0                                          | 0                           |
| Frame p99, offline build, desktop/phone | 8.5 / 8.5 ms                               | not rerun (same player)     |
| Core JS, gzip (budget 450 KB)           | 409 KB                                     | 409 KB                      |
| Data / media / fonts, gzip              | 198 KB / 795 KB / 53 KB                    | same                        |
| Goldens                                 | Linux; Windows differs 2.7% (warning only) | Linux; Windows differs 2.9% |

The flight warnings are all point symbols passing under an overlay while the
camera moves: on desktop, a gauge under the media at 2024 p = 0.45 and under
the story column at p = 0.9; on phones, a gauge under the attribution
(p = 0.75) or a scale bar (p = 0.85) in the 2024 flight, and under the legend
in the limits push-in (p = 0.45, 0.65) and the scope pull-back (p = 0.25,
0.45). Frame times come from software WebGL, so they show main-thread cost,
not a real GPU's frame rate.

Captures inspected for this sheet: both variants' live and offline contact
sheets; at full size, live atlas 2024 flight p = 0.5 and 2025 p = 1
(desktop and phone), live night 2024 p = 0 and p = 0.5 (desktop) and p = 1
(phone).

## Sheet 1 — Atlas (`examples/projects/potomac`)

Positron basemap tinted to warm paper, Mapterhorn terrain (1.5×) with
hillshade and sky, rust gauges, Source Serif 4 type.

| Area (points)                     | Evidence                                                                                                                                                                                                       | Known gaps                                                                                                                                                                                                                                                   |  Score |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -----: |
| Sense of place (15)               | Hillshade reads clearly on the Ridge-and-Valley; tinted roads and water; the opening shows the Chesapeake before closing in; context fill is a light outline so the basemap shows                              | Basemap labels are sparse at story zooms (few town names to orient by); the generalized river line has visible gaps in the pitched flight                                                                                                                    |     13 |
| Encoding clarity and honesty (20) | One shared size scale (area ∝ discharge, 26 px max) across all scenes; legend titled with units (ft³/s); every value, date and qualification in the narration; critic clean                                    | The 2025 drop is read by remembering 2024: no 2024 ghost or side-by-side, and Hancock 2025 (580 ft³/s) draws at about 4 px radius. The legend's reference circles (23,600 and 5,900) are both above every 2025 value. Only Point of Rocks has a 2025 callout |     16 |
| Motion and camera (15)            | Reveal from the Chesapeake, river fly-along pitched to 70°, push-in on Little Falls, pull-back; scroll-scrubbed; staggered gauge reveal; reduced motion gets each scene's final view (unit-tested); p99 8.5 ms | Reduced motion was not captured in a browser for this sheet. During the flight, callouts fade out, so the reader sees unnamed gauges. The 2025 scene has no camera move, only a brief highlight                                                              |      9 |
| Attention and annotation (15)     | Callouts with leaders and halos, placed clear of panels and controls every frame; 0 callout findings at all 98 sweep samples; callouts fade in downstream                                                      | 8 in-flight warnings where a gauge slides under an overlay (listed above). On phones at some 2024 rest positions one of three callouts can be hidden for lack of room                                                                                        |     10 |
| Typography and layout (15)        | Sidecar on desktop, bottom sheet on phone; deliberate serif type scale; `TEXT_OVERFLOW_LIKELY` clean, so no narration scrolls inside the phone sheet; 0 rest findings at desktop and phone                     | The desktop story column is wide and mostly empty above and below the card. On phones the attribution box is four lines tall over the map, and the legend plus photo take the top quarter, leaving a small map                                               |     12 |
| Depth and atmosphere (10)         | Terrain with hillshade; sky and horizon haze in the pitched flight                                                                                                                                             | No lighting or 3D data (deck.gl and three.js tiers are V2 and V3). The offline build has no terrain or basemap                                                                                                                                               |      8 |
| Performance and polish (10)       | No console errors in any run; works from `file://`; offline build makes zero requests; basemap fallback and notice tested with every host failing; 409 KB core JS within budget                                | No visible loading state (only `data-mb-state="loading"`); about 1.5 MB gzip in all, 795 KB of it the photograph. Not tested on a real phone or mid-range laptop GPU                                                                                         |      9 |
| **Total (100)**                   |                                                                                                                                                                                                                |                                                                                                                                                                                                                                                              | **77** |

## Sheet 2 — Night (`examples/projects/potomac-night`)

OpenFreeMap Dark tinted navy, the same terrain and sky, amber gauges, Inter
type. Everything in the atlas sheet applies, except:

| Area (points)                     | Differs from atlas                                                                                                                                                                   |  Score |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -----: |
| Sense of place (15)               | Hillshade is faint on the dark land. In the opening view the Chesapeake barely separates from the land, so the "start from the bay" framing reads weaker. Road shields are prominent |     13 |
| Encoding clarity and honesty (20) | Amber on navy gives the gauges very high contrast; the bright blue river highlight reads well. Same 2025 gaps as atlas                                                               |     16 |
| Motion and camera (15)            | Same                                                                                                                                                                                 |      9 |
| Attention and annotation (15)     | Same; the halos stand out more on dark                                                                                                                                               |     10 |
| Typography and layout (15)        | Inter sans on dark panels; the same column and phone gaps                                                                                                                            |     12 |
| Depth and atmosphere (10)         | The sky gradient reads more clearly than on atlas; the relief reads less clearly                                                                                                     |      8 |
| Performance and polish (10)       | Same                                                                                                                                                                                 |      9 |
| **Total (100)**                   |                                                                                                                                                                                      | **77** |

## Owner's scores and named defects

Scored 2026-10-23 by the owner, after viewing both stories online in
`preview`: **atlas 77, night 77**, both above the V1 target of 75.

| Area (points)                     | Atlas | Night |
| --------------------------------- | ----: | ----: |
| Sense of place (15)               |    13 |    13 |
| Encoding clarity and honesty (20) |    16 |    16 |
| Motion and camera (15)            |     9 |     9 |
| Attention and annotation (15)     |    10 |    10 |
| Typography and layout (15)        |    12 |    12 |
| Depth and atmosphere (10)         |     8 |     8 |
| Performance and polish (10)       |     9 |     9 |
| **Total (100)**                   |    77 |    77 |

The owner named no defects to fix before step 4.4. The weakest areas,
relative to their weight, are motion and camera (9/15) and attention and
annotation (10/15). The known gaps listed for those areas are the starting
points for raising Potomac toward the ≥ 85 that V4 needs.

## M3 review · Wave 1.4

On 2026-12-23 the owner delegated review to two agents. Each initially
scored Atlas 88 and Night 87. They independently reassessed both after
the [story and reader revisions](m3-eval/1.4A.md). Both gave the same
revised score to each theme.

| Area (points)                     | Cartography | Editorial |
| --------------------------------- | ----------: | --------: |
| Sense of place (15)               |          12 |        13 |
| Encoding clarity and honesty (20) |          19 |        20 |
| Motion and camera (15)            |          13 |        13 |
| Attention and annotation (15)     |          14 |        14 |
| Typography and layout (15)        |          14 |        13 |
| Depth and atmosphere (10)         |           8 |         8 |
| Performance and polish (10)       |           9 |         9 |
| **Total for each theme (100)**    |      **89** |    **90** |

The reviewers used offline Chromium captures at 1440 × 900 and 390 × 844,
including open evidence panels and blocked-provider phone views. Motion
scores are provisional judgments from framing and captures. Live terrain,
screen readers and hardware timing were outside this review. These scores
describe product review only. They cannot serve as human study observations.

Both reviewers confirmed that three station labels fit on phones even with
the fallback banner. The shorter Night columns are visible and each station
now carries its own qualifications. One phone leader still crosses the short
Hancock column. At the final desktop stop the map can omit the Little Falls
label while the card identifies the gauge and retains the evidence link.
