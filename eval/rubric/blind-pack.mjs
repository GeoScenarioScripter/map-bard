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
// Reviewer codes refer to exact stripped rasters. Repeated layouts unique to
// one production family are a warning even when there is no explicit branding.
export function checkCues(rows) {
  const cues = new Map();
  for (const row of rows) {
    for (const view of ['desktop', 'phone']) {
      const hashes = row.reviewed?.[view];
      if (!hashes || hashes.length !== row[view].length) throw Error('Review raster first');
      if (row.built && new Set(hashes).size !== hashes.length) throw Error('Repeated review frame');
      for (const hash of hashes) {
        const layout = row.visualReview?.[hash];
        if (
          !['article', 'sidebar', 'overlay', 'map', 'other', 'blank'].includes(layout) ||
          (row.built && layout === 'blank')
        )
          throw Error('Missing visual review or visible authoring cue');
        if (layout === 'blank') continue;
        const key = view + '/' + layout;
        const cue = cues.get(key) ?? { tasks: new Set(), families: new Set() };
        cue.tasks.add(row.task);
        cue.families.add(row.condition === 'C1' ? 'imperative' : 'declarative');
        cues.set(key, cue);
      }
    }
  }
  for (const [key, cue] of cues)
    if (cue.tasks.size > 1 && cue.families.size === 1)
      throw Error('Recurring layout reveals production family: ' + key);
}

export function build(input, dir, phase, inspection = false) {
  const rows = shuffle(select(input, phase));
  if (!inspection) {
    if (rows.some((row) => row.metadataOnly)) throw Error('Rehearsal only. No ratings.');
    checkCues(rows);
  }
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
  writePage(publicDir, inspection ? inspect : review, { entries, scale });
}

// This pass has no scores or production guesses. Only the private key maps
// the random file names to digests and experimental assignments.
function inspect({ entries }, save) {
  const { document } = globalThis;
  const main = document.querySelector('main');
  main.className = 'wide';
  const answers = {};
  const frames = entries.flatMap((item) => item.files);
  function show(i) {
    if (i === frames.length) {
      main.innerHTML =
        '<h1>Inspection complete</h1><button class="action">Save inspection</button>';
      main.querySelector('button').onclick = () => save(answers);
      return;
    }
    const { view, file } = frames[i];
    main.innerHTML =
      '<header>Frame ' +
      (i + 1) +
      ' of ' +
      frames.length +
      '</header><img><form autocomplete="off"><label>Which layout is visible? Flag any name, branding or distinctive tool cue first.<select required><option value="">Choose</option><option value="cue">Identifying cue</option><option value="article">Article</option><option value="sidebar">Sidebar</option><option value="overlay">Floating card</option><option value="map">Map only</option><option value="other">Other</option><option value="blank">Blank</option></select></label><button type="submit">Continue</button></form>';
    const image = main.querySelector('img');
    image.src = file;
    image.alt = view + ' frame';
    main.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      answers[file] = main.querySelector('select').value;
      show(i + 1);
      globalThis.scrollTo(0, 0);
    };
  }
  show(0);
}

export function reviewedRows(key, answers) {
  return Object.values(key).map((row) => {
    const visualReview = {};
    const index = { desktop: 0, phone: 0 };
    for (const { file, view } of row.files) {
      const hash = row.reviewed[view][index[view]++];
      if (
        !Object.hasOwn(answers, file) ||
        (visualReview[hash] && visualReview[hash] !== answers[file])
      )
        throw Error('Missing or inconsistent inspection');
      visualReview[hash] = answers[file];
    }
    return { ...row, visualReview };
  });
}

function review({ entries, scale }, save) {
  const { document, FormData, crypto } = globalThis;
  const main = document.querySelector('main');
  main.className = 'wide';
  const rater = crypto.randomUUID();
  const responses = [];
  // Keep production categories out of the scoring task until all scores are locked.
  const probes = entries.filter((item) => item.guess);
  function show(index) {
    const guessing = index >= entries.length;
    const item = guessing ? probes[index - entries.length] : entries[index];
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
    if (guessing) {
      main.querySelector('header').textContent =
        'Follow-up ' + (index - entries.length + 1) + ' of ' + probes.length;
      form.innerHTML =
        '<label>How do you think this story was produced?<select name="guess" required><option value="">Choose</option><option value="imperative">Bespoke code</option><option value="declarative">Declarative tool</option><option value="unknown">Unsure</option></select></label><button type="submit">Continue</button>';
      form.onsubmit = (event) => {
        event.preventDefault();
        responses.find((r) => r.id === item.id).guess = form.elements.guess.value;
        show(index + 1);
        globalThis.scrollTo(0, 0);
      };
      return;
    }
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
      responses.push({ id: item.id, scores, guess: null });
      show(index + 1);
      globalThis.scrollTo(0, 0);
    };
  }
  show(0);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, dir, phase, inspection, answers] = process.argv.slice(2);
  if (file === '--cues') {
    const rows = reviewedRows(JSON.parse(readFileSync(dir)), JSON.parse(readFileSync(phase)));
    checkCues(rows);
    process.stdout.write(
      'No flagged layout or explicit cues. Human blinding remains unverified.\n',
    );
  } else if (inspection && inspection !== '--inspect') {
    const input = JSON.parse(readFileSync(file));
    const inspected = reviewedRows(
      JSON.parse(readFileSync(inspection)),
      JSON.parse(readFileSync(answers)),
    );
    const id = (r) => [r.phase, r.task, r.model, r.condition, r.repeat].join('/');
    const codes = new Map(inspected.map((r) => [id(r), r.visualReview]));
    if (inspected.some((r) => r.metadataOnly)) throw Error('Rehearsal only. No ratings.');
    build(
      input.map((row) => ({ ...row, visualReview: codes.get(id(row)) })),
      dir,
      phase,
    );
  } else build(JSON.parse(readFileSync(file)), dir, phase, inspection === '--inspect');
}
