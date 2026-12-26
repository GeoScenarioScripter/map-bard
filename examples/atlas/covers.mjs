// Editorial covers, projected from the same verified bytes as the player.
// Use a circular, oblique orthographic window. The scales and exact values
// belong to the stories. No online tiles or external images are needed.
export const escapeText = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function cover({ id, colors, frame, pins }, sources) {
  const [water, land, accent] = colors;
  const [lon, lat, radius] = frame;
  const rad = Math.PI / 180;
  const scale = 414 / Math.sin(radius * rad);
  const cos = Math.cos(lat * rad),
    sin = Math.sin(lat * rad);
  const project = ([x, y]) => {
    const dx = (x - lon) * rad,
      dy = y * rad;
    return [
      Math.round(scale * Math.cos(dy) * Math.sin(dx)),
      Math.round(scale * (sin * Math.cos(dy) * Math.cos(dx) - cos * Math.sin(dy))),
    ];
  };
  function paths(coords) {
    if (!coords.length) return '';
    if (typeof coords[0][0] !== 'number') return coords.map(paths).join('');
    const points = coords.map(project);
    if ([0, 1].some((k) => points.every((p) => p[k] > 425) || points.every((p) => p[k] < -425)))
      return '';
    return (
      'M' +
      points
        .filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) >= 1)
        .join(' ')
    );
  }
  const path = (name) => (sources[name] ?? []).map((f) => paths(f.geometry.coordinates)).join('');
  const globe = path('land');
  const grid = [];
  for (let i = -5; i <= 5; i++) {
    const step = radius / 4;
    const meridian = [],
      parallel = [];
    for (let j = -60; j <= 60; j++) {
      const delta = (j * step) / 10;
      meridian.push([lon + (i * step) / cos, lat + delta]);
      parallel.push([lon + delta / cos, lat + i * step]);
    }
    grid.push(meridian, parallel);
  }
  const dot = ([x, y], r, fill, opacity = 1) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
  function details() {
    if (id === 'beryl') {
      const trace = path('track');
      return (
        `<path class="haze" d="${trace}"/><path class="trail" d="${trace}"/>` +
        sources.fixes
          .map((f) => {
            const xy = project(f.geometry.coordinates);
            return dot(xy, 11, accent, 0.12) + dot(xy, 4.2, '#fff3ca');
          })
          .join('')
      );
    }
    if (id === 'totality')
      return (
        `<path d="${path('shadow')}" fill="#c489ff" opacity=".64"/><path class="haze" d="${path('axis')}"/><path class="trail" d="${path('axis')}"/>` +
        sources.clock.map((f) => dot(project(f.geometry.coordinates), 4, accent)).join('')
      );
    if (id === 'grain-corridor') {
      return sources.cargo
        .map((f) => {
          const [a, b] = f.geometry.coordinates.map(project);
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.abs(a[0] - b[0]) * 0.3];
          return (
            `<path d="M${a} Q${mid} ${b}" fill="none" stroke="${accent}" stroke-width="${f.properties.share}" opacity=".77"/>` +
            dot(b, 6, 'white')
          );
        })
        .join('');
    }
    if (id === 'sun-share')
      return sources['power-2025']
        .map(
          (f) =>
            `<path d="${paths(f.geometry.coordinates)}" fill="${accent}" opacity="${Math.min(1, f.properties.share / 30)}" stroke="${water}" stroke-width="1.5"/>`,
        )
        .join('');
    if (id === 'mandalay')
      return sources.events
        .map((f) => {
          const xy = project(f.geometry.coordinates);
          return dot(xy, 17, accent, 0.18) + dot(xy, 6, accent);
        })
        .join('');
    const [source, key] = {
      'forest-front': ['loss-2025', 'loss'],
      'container-coast': ['ports-2023', 'teu'],
      connected: ['access-2023', 'access'],
      'red-sea': ['oil-2024', 'flow'],
      'coral-sea': ['cover-2025', 'cover'],
    }[id];
    const max = Math.max(...sources[source].map((f) => f.properties[key]));
    return sources[source]
      .map((f) => {
        const xy = project(f.geometry.coordinates),
          r = 43 * Math.sqrt(f.properties[key] / max);
        return dot(xy, r * 1.38, accent, 0.1) + dot(xy, r, accent, 0.85) + dot(xy, 5, 'white');
      })
      .join('');
  }
  const labels = pins
    .map(([name, lon, lat]) => {
      const [x, y] = project([lon, lat]);
      const dir = x > 80 ? -1 : 1;
      const h = y < -230 ? 1 : -1;
      return `<g transform="translate(${x} ${y})">
     <circle r="12" fill="${water}" stroke="#fff6d7" stroke-width="2"/>
     <circle r="5" fill="${accent}"/>
     <path d="M${dir * 9} ${9 * h} l${dir * 29} ${29 * h} h${dir * 22}" fill="none" stroke="white" stroke-width="1.8"/>
     <text x="${dir * 67}" y="${38 * h + 7}" text-anchor="${dir === 1 ? 'start' : 'end'}" paint-order="stroke" stroke="#0a2338" stroke-width="6" fill="#fff" font-family="Arial, sans-serif" font-weight="bold" font-size="23">${escapeText(name)}</text>
   </g>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-460 -460 920 920">
 <defs>
   <clipPath id="rim"><circle r="414"/></clipPath>
   <radialGradient id="light" cx="65%" cy="28%" r="77%"><stop stop-color="#8fffff" stop-opacity=".17"/><stop offset=".62" stop-color="#01132a" stop-opacity="0"/><stop offset="1" stop-color="#000c1e" stop-opacity=".79"/></radialGradient>
   <pattern id="dots" patternUnits="userSpaceOnUse" width="5" height="5"><circle cx="1" cy="1" r=".9" fill="#fff" opacity=".19"/></pattern>
   <path id="land" d="${globe}"/>
 </defs>
 <style>.trail,.haze{fill:none;stroke:${accent};stroke-width:4;stroke-linecap:round;stroke-linejoin:round}.haze{stroke-width:17;opacity:.2}</style>
 <circle r="440" stroke="#bde2ea" fill="none" stroke-opacity=".25"/>
 <circle r="432" stroke="#bde2ea" fill="none" stroke-opacity=".52" stroke-width="7" stroke-dasharray="1 6.54"/>
 <circle r="432" stroke="#d2edec" fill="none" stroke-width="14" stroke-dasharray="2 73.4"/>
 <g clip-path="url(#rim)">
   <circle r="414" fill="${water}"/>
   <path d="${path('shelf')}" fill="none" stroke="#8cb9e2" stroke-width="1.5" opacity=".35"/>
   <use href="#land" fill="${land}" stroke="#a1dbdb" stroke-opacity=".45" stroke-width="1.4" fill-rule="evenodd"/>
   <use href="#land" fill="url(#dots)" fill-rule="evenodd"/>
   <path d="${path('lakes')}" fill="${water}"/>
   <path d="${path('rivers')}" fill="none" stroke="#78cad7" opacity=".75" stroke-width="1.7"/>
   <path d="${path('reefs')}" fill="none" stroke="#9affec" stroke-width="3"/>
   <path d="${paths(grid)}" fill="none" stroke="#ccf6ff" stroke-width="1.25" opacity=".22"/>
   <circle r="414" fill="url(#light)"/>
   ${details()}
 </g>
 <circle r="414" fill="none" stroke="#c8f3fc" stroke-width="2" stroke-opacity=".5"/>
 <style>#thumbnail:target{display:none}</style>
 <g id="thumbnail">${labels}</g>
 </svg>`;
}
