import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';
import { sha256, shuffle, writePage } from '../reader-study/pages.mjs';

export const scale = {
  place: [15, 'Geography and orientation'],
  encoding: [20, 'Scales, measurement and qualifications'],
  motion: [15, 'Camera and transition continuity'],
  attention: [15, 'Annotations and visual hierarchy'],
  layout: [15, 'Typography, desktop and mobile layout'],
  depth: [10, 'Depth cues and visual separation'],
  polish: [10, 'Polish and rendering stability across frames'],
};

// A common source notice for every panel preserves the mandatory creator credit
// without associating any individual specimen with an authoring tool.
export function credits() {
  const root = new URL('../benchmarks/', import.meta.url);
  const bytes = readFileSync(new URL('MANIFEST.sha256', root));
  if (sha256(bytes) !== '4e9197d74b89e04abd3374540a73aed261ea2174b27c777a236bf920c6558080')
    throw Error('Wrong corpus');
  const records = bytes
    .toString()
    .split(/\r?\n/)
    .filter((line) => line.endsWith('/data/CREDITS.md'));
  if (records.length !== 9) throw Error('Incomplete credit set');
  return records
    .map((line) => {
      const [digest, file] = line.split('  ');
      const notice = readFileSync(new URL(file, root));
      if (sha256(notice) !== digest) throw Error('Unexpected source notice');
      return notice.toString();
    })
    .join('\n\n');
}
export function select(rows, phase) {
  if (!['calibration', 'pilot', 'confirmatory'].includes(phase) || !rows.length)
    throw Error('Unknown review set');
  const groups = new Map();
  for (const row of rows) {
    const { task, model, condition, repeat, coverage } = row;
    if (
      row.phase !== phase ||
      !/^T[1-9]$/.test(task) ||
      (phase === 'pilot'
        ? typeof model !== 'string' ||
          !/^P[1-6]$/.test(model) ||
          model !== rows[0].model ||
          (row.protocol !== undefined && row.protocol !== 'pilot-v' + model.slice(1)) ||
          !/^T[14578]$/.test(task) ||
          repeat !== 1
        : !/^M[1-6]$/.test(model)) ||
      typeof row.built !== 'boolean' ||
      (!row.built && coverage !== 0) ||
      !/^C(1|2|2\.5|3|4)$/.test(condition) ||
      ![1, 2, 3].includes(repeat) ||
      !Number.isFinite(coverage) ||
      coverage < 0 ||
      coverage > 1
    )
      throw Error('Invalid run or phase');
    if (phase === 'confirmatory' && condition === 'C2.5') continue;
    const id = [task, model, condition].join('/');
    const runs = groups.get(id) ?? [];
    if (runs.some((r) => r.repeat === repeat)) throw Error('Duplicate run');
    runs.push(row);
    groups.set(id, runs);
  }
  const size = { calibration: 9, confirmatory: 216, pilot: 25 }[phase];
  if (size && groups.size !== size) throw Error('Incomplete pack');
  return [...groups.values()].map((runs) => {
    if (runs.length !== (phase === 'confirmatory' ? 3 : 1)) throw Error('Incomplete repeats');
    return runs.sort((a, b) => a.coverage - b.coverage || a.repeat - b.repeat)[
      Math.floor(runs.length / 2)
    ];
  });
}

// The raster is the only author artifact. Drop text, source paths, time and color profiles.
// Reviewed Playwright captures must be opaque RGB or RGBA, never indexed PNGs.
export function pixels(bytes) {
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw Error('Expected PNG');
  const chunks = [bytes.subarray(0, 8)];
  let image = false;
  for (let pos = 8; pos + 12 <= bytes.length; ) {
    const end = pos + 12 + bytes.readUInt32BE(pos);
    if (end > bytes.length) break;
    const type = bytes.toString('ascii', pos + 4, pos + 8);
    if (pos === 8 && (type !== 'IHDR' || ![2, 6].includes(bytes[25])))
      throw Error('Expected truecolor PNG');
    if (['IHDR', 'IDAT', 'IEND'].includes(type)) chunks.push(bytes.subarray(pos, end));
    if (type === 'IDAT') image = true;
    if (type === 'IEND' && image && end === pos + 12) return Buffer.concat(chunks);
    pos = end;
  }
  throw Error('Incomplete PNG');
}

function guesses(rows) {
  const groups = [...new Set(rows.map((r) => r.condition))].map((c) =>
    rows.filter((r) => r.condition === c),
  );
  const count = Math.round(rows.length / 10);
  const sorted = shuffle(groups).sort((a, b) => (b.length % 10) - (a.length % 10));
  const extra = count - groups.reduce((n, g) => n + Math.floor(g.length / 10), 0);
  return new Set(
    sorted.flatMap((group, i) =>
      shuffle(group).slice(0, Math.floor(group.length / 10) + Number(i < extra)),
    ),
  );
}
export function build(input, dir, phase) {
  const rows = shuffle(select(input, phase));
  const probe = guesses(rows);
  const key = {};
  mkdirSync(dir);
  const publicDir = join(dir, 'review');
  mkdirSync(publicDir);
  const entries = rows.map((row) => {
    const id = randomUUID();
    const files = [];
    for (const view of ['desktop', 'phone']) {
      const captures = row[view];
      if (!Array.isArray(captures) || captures.length < 2)
        throw Error('Both viewports and transitions required');
      for (const [index, path] of captures.entries()) {
        const image = pixels(readFileSync(path));
        if (row.reviewed?.[view]?.[index] !== sha256(image))
          throw Error('Review raster for visible branding and leakage first');
        const file = randomUUID() + '.png';
        writeFileSync(join(publicDir, file), image);
        files.push({ view, file });
      }
    }
    key[id] = { ...row, guess: probe.has(row), files };
    return { id, files, guess: probe.has(row) };
  });
  writeFileSync(join(dir, 'private.json'), JSON.stringify(key, null, 2));
  writeFileSync(join(publicDir, 'CREDITS.md'), credits());
  writePage(publicDir, review, { entries, scale });
}

function review({ entries, scale }, save) {
  const { document, FormData, crypto } = globalThis;
  const main = document.querySelector('main');
  main.className = 'wide';
  const rater = crypto.randomUUID();
  const responses = [];
  function show(index) {
    const item = entries[index];
    if (!item) {
      main.innerHTML = '<h1>Review complete</h1><button class="action">Save ratings</button>';
      main.querySelector('button').onclick = () => save({ rater, responses });
      return;
    }
    main.innerHTML =
      '<header>Specimen ' +
      (index + 1) +
      ' of ' +
      entries.length +
      '</header><h1>Review the sequence</h1><article></article><form autocomplete="off"><p>Score each dimension from zero (absent or misleading) through half credit (usable with a material defect) to full credit (clear and consistent). Use whole points. Judge only what the frames show.</p></form>';
    for (const { view, file } of item.files) {
      const img = document.createElement('img');
      img.src = file;
      img.alt = view + ' frame';
      main.querySelector('article').append(img);
    }
    const form = main.querySelector('form');
    for (const [field, [max, label]] of Object.entries(scale)) {
      form.insertAdjacentHTML(
        'beforeend',
        '<label>' +
          label +
          ' / ' +
          max +
          '<input required type="number" min="0" max="' +
          max +
          '" name="' +
          field +
          '"></label>',
      );
    }
    form.insertAdjacentHTML('beforeend', '<button type="submit">Record scores</button>');
    form.onsubmit = (e) => {
      e.preventDefault();
      const scores = Object.fromEntries(new FormData(form));
      const finish = (guess) => {
        responses.push({ id: item.id, scores, guess });
        show(index + 1);
        globalThis.scrollTo(0, 0);
      };
      if (!item.guess) return finish(null);
      form.innerHTML =
        '<label>How do you think this story was produced?<select name="guess" required><option value="">Choose</option><option value="imperative">Bespoke code</option><option value="declarative">Declarative tool</option><option value="unknown">Unsure</option></select></label><button type="submit">Continue</button>';
      form.onsubmit = (event) => {
        event.preventDefault();
        finish(form.elements.guess.value);
      };
    };
  }
  show(0);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, dir, phase] = process.argv.slice(2);
  build(JSON.parse(readFileSync(file)), dir, phase);
}
