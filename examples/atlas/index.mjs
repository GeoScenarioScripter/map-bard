import { escapeText as html } from './covers.mjs';
const arrow = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>`;
const logo = `<svg aria-hidden="true" width="37" height="37" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="20" cy="20" r="17"/><ellipse cx="20" cy="20" rx="8" ry="17" transform="rotate(27 20 20)"/><path d="M4 13l32 14M13 4l5 13 12-6-4 11" /></svg>`;
export function indexPage(stories) {
  const count = stories.length;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>World atlas · MapBard</title>
<link rel="stylesheet" href="atlas.css">
<script defer src="browse.js"></script>
</head>
<body>
<header><div class="brand">${logo}MapBard</div><span class="edition">World atlas</span><a href="#collection">All stories <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z"/></svg></a></header>
<main>
<h1 class="sr">World atlas</h1>
<section class="feature" aria-label="Featured stories" aria-roledescription="carousel">
<div aria-live="polite" aria-atomic="true">
${stories
  .map(
    ({ id, title, place, when, deck, colors }, i) => `
<article style="--accent:${colors[2]}" ${i ? 'hidden' : ''}>
  <div class="copy">
    <div class="locator">${html(place)} <span>${html(when)}</span></div>
    <h2>${html(title)}</h2>
    <p>${html(deck)}</p>
    <a class="read" href="${id}/index.html">Read story ${arrow}</a>
  </div>
  <img class="plate" alt="" width="920" height="920" src="${id}.svg">
</article>`,
  )
  .join('')}
</div>
<nav aria-label="Browse featured stories" hidden>
<button type="button" aria-label="Previous story">${arrow}</button>
<div class="step"><span>01</span><i></i>${count}</div>
<button type="button" aria-label="Next story">${arrow}</button>
</nav>
</section>
<section id="collection" aria-labelledby="catalog" tabindex="-1">
<div class="heading"><h2 id="catalog">All stories</h2><p>Select a figure in a story to see its source.</p></div>
<div class="gallery">
${stories
  .map(
    ({ id, title, place, when, colors }) => `<a href="${id}/index.html">
<div class="tile" style="background:${colors[0]}"><img src="${id}.svg#thumbnail" width="920" height="920" alt=""></div>
<div class="meta">${html(place)} <span>${html(when)}</span></div>
<h3>${html(title)}</h3>
</a>`,
  )
  .join('')}
</div>
</section>
</main>
<footer>Illustrated with Natural Earth and the data credited in each story.<a href="#">Back to top ↑</a></footer>
</body>
</html>`;
}
