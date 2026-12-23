# Compiled player

`player.ts` owns scene lifetime. It removes the prior scene's map layers, sources,
media markers, popups, callouts, controls and legend before binding the next
scene. Re-entering a scene reapplies compiled defaults.

The player accepts compiled spec 0.7.0. The optional `evidence/` reader uses
UTF-16 spans to render buttons in titles, narration, annotations and legends.
`player.update(sceneId, p, armed)` receives scroll
progress and evaluates the scene's compiled tracks every frame (`motion.ts`).
`scrub` follows `p`, `play` runs once after the scene reaches its trigger line,
`loop` repeats until paused, `step` jumps to the final state. The camera goes
through `setCamera(state, 'cut')`, so the adapter's layout padding and zoom
offset apply to every frame. Layer tracks use `setLayerProperty` or staggered feature values.
Between scenes the camera blends from what the reader saw, using the later
scene's `transitionIn` in either scroll direction. The first entry cuts. Under
`prefers-reduced-motion` the player applies each scene's `reducedMotion` policy of `step`
(final states), `shorten` (only short data fades) or `keep`. `onMotionChange`
reports when a scene has a loop so the page can show its pause control, and
`setPaused` freezes loops. `seek(sceneId, p)` settles timed tracks for
deterministic captures. Easing math comes from the Zod-free
`@mapbard/schema/easing` entry.

The normal renderer build emits the classic script at
`@mapbard/renderer/player.js`. Its global `MapBardCompiledPlayer` exposes
`createPlayer`, `createDomView`, `createMapLibreAdapter` and `trackScenes`.
The generated page loads MapLibre and supplies GeoJSON by source ID. Optional
`vendor/tier-deck.js` and `vendor/tier-three.js` scripts call `registerTier`
after the player loads and before the compiled app runs.

`createMapLibreAdapter(story, data, map, maplibregl, options)` registers
MapLibre sources and creates each required tier once. The adapter uses the
compiled scales and routes layers by backend. The app passes the payload from
`compiled-models.js` as `options.models` when a scene needs a model. The
three.js tier uses `phase` to advance particles or rotate named model parts.

## Comparison and chart lifetime

The build emits `vendor/tier-compare.js` and `vendor/tier-charts.js` independently.
Each calls `registerFeature` with its factory after the core player loads.
`checkFeatureScripts` checks all scenes at startup. [features.ts](features.ts)
mounts the comparison and then the chart, forwards measured CSS rectangles,
and shares selection between them. A selection carries `runtimeLayerId`,
`featureId` and `pinned`. The observations identify the paired site. A preview
cannot replace a pin. Escape clears it. Exit and rollback abort listeners
before disposal and release pending waits.

- [Swipe](comparison/index.ts) clips two SVG layers on one projection. Picking
  tests the pointer against the panel clip before the circle. The divider moves
  one percentage point at a time by keyboard and reaches both endpoints.
- [Synchronized maps](comparison/camera.ts) temporarily add a second WebGL2
  context. One controller batches gestures from either pane per animation
  frame and sets both cameras. The idle check rejects projection drift above
  one CSS pixel. The controller removes the peer on exit.
- Small multiples use the same controller to copy the flat local background
  from the first pane during the map's render event. The grid has two columns
  except for a pair on phones, which stacks. Provider imagery is excluded.
- [Chart buttons](charts/chart.ts) carry accessible labels, exact readings and
  SVG marks. The [single-map adapter](charts/map.ts) handles picking for a
  standalone chart. Combined scenes receive picks from the comparison.
- [Chapter titles](chapter.ts) get their own scroll stops. A title has a
  `chapter:<sceneId>` capture ID and no visible panels or symbols. The
  adjacent scene retains its original ID and trigger.

## Capture and layout

For deterministic screenshots, set `window.MAPBARD_CAPTURE = true` before
page load. Call `window.MapBardStory.seek(sceneId, p)` and await
`window.MapBardStory.whenIdle()` to allow the map and active tiers to draw.
On a swipe scene, use `setFraction(0)` or `setFraction(1)` on that same hook
to capture an endpoint. Use `select({ runtimeLayerId, featureId, pinned: true })`
for the selected state. Await `whenIdle()` after each change. Match each
`symbols()` circle to its own `panels()` clip in viewport CSS pixels.
Restore the authored fraction and call `select(null)` before `release()`
resumes scroll tracking. A failed required view rejects the idle wait.
See the [offline gallery commands](../../../README.md#try-the-comparison-galleries).

Annotations render as compiled callouts in a DOM overlay inside the map
container. They include labels for screen readers, decorative SVG
leader lines and target halos. `callout-placement.ts` re-places them on every
map frame against the screen edge, other callouts, point symbols, projected model bounds and
the screen rects returned by the adapter's `obstacles` option (the compiled page
passes the layout's reserved card area, the rail and the map controls).

`createDomView({ scenes, media, controls, legends })` expects authored scene
elements with `data-scene-id` and distinct media, control and legend hosts. Give
the legend host class `mb-legend-host`. The included runtime stylesheet styles it.
`trackScenes(player, elements, story.scenes)` reports the active scene and its
progress on every scroll or resize frame (wheel, touch and keyboard all scroll
the page). Each section is `scrollLength` + 1 viewports tall and holds its card
in a one-viewport sticky frame. Progress runs 0 to 1 while the card rests, and the
scene becomes active when its top crosses its `trigger` line during the
one-viewport transit from the previous card. It returns `measure`, `pin` and
`release` (capture only) and `dispose`. Call the tracker's `dispose()`,
`player.dispose()` and `adapter.dispose()` on page teardown. Native buttons open media marker
popups. Checkboxes and sliders are keyboard operable. Slider arrow keys move by
one percent of the authored range, Page keys by ten percent, and Home/End to
the endpoints.

Build the workspace before running `corepack pnpm --filter @mapbard/renderer test`. Run `corepack pnpm test:browser` from the repository root to exercise the generated page in a browser.
