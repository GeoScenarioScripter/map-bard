# Offline browser API

## Files and loading

- Entry point `index.html`. The viewport meta content is
  `width=device-width,initial-scale=1`. Paths are relative to the document
  for scripts and links, and to the stylesheet for CSS URLs.
- MapLibre GL JS 6.1.0 uses `vendor/maplibre-gl.css` and three classic
  scripts before map construction. The execution order for file and HTTP is
  1. `vendor/maplibre-gl.js` defines `maplibregl`.
  2. `vendor/maplibre-gl-worker.js` defines `window.MAPBARD_MAPLIBRE_WORKER`
     as source text.
  3. `vendor/worker.js` calls `maplibregl.setWorkerUrl` with a Blob URL.
- Optional classic scripts `vendor/deck.js` and `vendor/THREE.js` define
  `deck` and `THREE`. Latin variable fonts for CSS `@font-face` are
  `vendor/inter.woff2` and `vendor/source-serif-4.woff2`.
  Versions and licenses are in `vendor/versions.json` and `vendor/LICENSE-*.txt`.
- Network access is disabled. Classic `<script src="…"></script>` can load
  a relative JS file under `file:`. Local fetch and module imports are
  subject to origin restrictions. Scripts share the window global.

## Data and files

`write` replaces one root HTML, JS, CSS, JSON or SVG file. `transform`
runs a JavaScript function body with a `raw` object keyed by basename.
JSON and GeoJSON are parsed, GLB is base64 and other files are UTF-8 text.
The function returns a map from `derived/name.ext` paths to text or JSON
values. Extensions are js, json, geojson, csv and txt.
Strings are written verbatim. `JSON.stringify(value)` serializes data
for a classic script assignment like `window.data = …`.
Successful transforms replay in order outside the browser.

## Map and camera

`new maplibregl.Map({container, style, center, zoom, bearing, pitch})`
accepts an empty HTML element or its ID as container. CSS sets its size.
Coordinates are `[longitude, latitude]` in degrees. Bearing and pitch use
degrees. `map.resize()` updates the canvas to the container size.

- `map.on(type, listener)`, `map.once(type, listener)`, `map.off(type, listener)`.
  Events include `load` after the initial render, `move`, `moveend`, `idle`
  and `error` with `event.error`.
- `map.jumpTo(options)`, `map.easeTo(options)`, `map.flyTo(options)` take
  camera fields. Animated changes accept `duration` in milliseconds.
  `map.fitBounds([[west,south],[east,north]], {padding, maxZoom})` uses
  pixel padding. `map.getCenter()` returns a LngLat. `map.project(lngLat)`
  returns a point in map pixels. `map.unproject(point)` reverses it.

## Style and sources

An inline style has `version: 8`, `sources` keyed by source ID
and a `layers` array. A GeoJSON source is `{type:"geojson", data}` with
object data. A FeatureCollection has a `features` array of Features
with `geometry`, `properties` and optional `id`.

- With the style loaded, `map.addSource(id, source)` registers a source.
  `map.getSource(id).setData(data)` replaces GeoJSON asynchronously.
  `map.addLayer(layer, beforeId)` inserts before a layer or appends when
  beforeId is omitted. A layer has a unique `id`, `type`, optional
  `layout`, `paint` and `filter`. Data layers reference a source ID via `source`.
- Types include background, fill, line, circle and fill-extrusion.
  Paint keys include `background-color`, `fill-color`, `fill-opacity`,
  `line-color`, `line-width`, `circle-color`, `circle-radius`,
  `fill-extrusion-color` and `fill-extrusion-height`. Layout `visibility`
  takes `"visible"` or `"none"`.
- Expressions use prefix arrays. `["get", key]` reads a feature property.
  `["case", test, value, fallback]` branches. `["interpolate", ["linear"], input, x0, y0, x1, y1]`
  uses ascending numeric stops. `map.setPaintProperty(id, key, value)`,
  `map.setLayoutProperty(id, key, value)` and `map.setFilter(id, filter)`
  update a layer.

## Interaction and optional libraries

`map.on("click", layerId, listener)` supplies `event.features`, `event.point`
and `event.lngLat`. `map.queryRenderedFeatures(point, {layers})` takes an
array of layer IDs. `map.setFeatureState({source, id}, state)` merges fields
read by `["feature-state", key]` in supported paint expressions.
DOM elements have `addEventListener(type, listener)`, `textContent`,
`classList` and `getBoundingClientRect()`.

deck.gl 9.4.0 exposes `new deck.MapLibreOverlay({interleaved, layers})`
for `map.addControl(overlay)` and `overlay.setProps({layers})`.
three.js 0.186.1 includes `THREE.GLTFLoader`. Its `setMeshoptDecoder`
accepts `THREE.MeshoptDecoder`. `parse(buffer, path, onLoad, onError)`
accepts GLB ArrayBuffer data. The result has a `scene`.

## Verification

`check` opens the file in Chromium at 1440 × 900 and 390 × 844 with touch
on the latter. Observations include errors, console logs, body text excerpt,
inner width and canvas count. Screenshots are saved separately.
