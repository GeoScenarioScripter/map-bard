## Responsive layout

Keep `#map` fixed or sticky at full viewport height. Reserve a column for
prose or float a card or caption over the map. Use a media query for a
full-width map and bottom sheet or card on phones. Call `map.resize()`
on layout changes. Keep controls unbranded.
For scales, call `map.addControl(new maplibregl.ScaleControl({ unit }))`
once per unit (`'metric'`, `'imperial'`).
