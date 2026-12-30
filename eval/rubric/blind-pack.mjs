import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';
import { corpusDigest } from '../harness/inputs.mjs';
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
export function credits(phase) {
  const root = new URL('../benchmarks/', import.meta.url);
  const bytes = readFileSync(new URL('MANIFEST.sha256', root));
  if (sha256(bytes) !== corpusDigest) throw Error('Wrong corpus');
  const records = bytes
    .toString()
    .split(/\r?\n/)
    .filter((line) => line.endsWith('/data/CREDITS.md'));
  if (records.length !== 31) throw Error('Incomplete credit set');
  return records
    .filter((line) =>
      phase === 'pilot'
        ? / T[1-9]-/.test(line)
        : ['rehearsal', 'calibration'].includes(phase)
          ? / T[123]-/.test(line)
          : true,
    )
    .map((line) => {
      const [digest, file] = line.split('  ');
      const notice = readFileSync(new URL(file, root));
      if (sha256(notice) !== digest) throw Error('Unexpected source notice');
      return notice.toString();
    })
    .join('\n\n');
}
export function select(rows, phase, inspection = false) {
  const rehearsal = phase === 'rehearsal';
  if (rehearsal && inspection !== true) throw Error('Rehearsal only. No ratings.');
  if (!['calibration', 'pilot', 'confirmatory', 'rehearsal'].includes(phase) || !rows.length)
    throw Error('Unknown review set');
  if (rehearsal) {
    const tasks = new Set(rows.map((r) => r.task));
    if (
      tasks.size < 2 ||
      !rows.some((r) => r.condition === 'C1') ||
      !rows.some((r) => r.condition !== 'C1')
    )
      throw Error('Rehearsal requires two development tasks and both families');
  }
  const groups = new Map();
  for (const row of rows) {
    const { task, model, condition, repeat, coverage } = row;
    if (rehearsal) {
      if (!['T1', 'T2', 'T3'].includes(task) || model !== 'development' || ![1, 2].includes(repeat))
        throw Error('Invalid run or phase');
    } else if (phase === 'pilot') {
      if (
        typeof model !== 'string' ||
        !/^P[1-7]$/.test(model) ||
        model !== rows[0].model ||
        (row.protocol !== undefined && row.protocol !== 'pilot-v' + model.slice(1)) ||
        !/^T[14578]$/.test(task) ||
        repeat !== 1
      )
        throw Error('Invalid run or phase');
    } else if (!/^M(?:10|[1-9])$/.test(model)) throw Error('Invalid run or phase');
    if (
      row.phase !== phase ||
      !/^T(?:[1-9]|[12]\d|3[01])$/.test(task) ||
      (phase === 'calibration' && !/^T[123]$/.test(task)) ||
      typeof row.built !== 'boolean' ||
      (!row.built && coverage !== 0) ||
      !['C1', 'C2', 'C2.5', 'C3', 'C4'].includes(condition) ||
      ![1, 2, 3].includes(repeat) ||
      !Number.isFinite(coverage) ||
      coverage < 0 ||
      coverage > 1
    )
      throw Error('Invalid run or phase');
    if (phase === 'confirmatory' && condition === 'C2.5') continue;
    const id = [task, model, condition, rehearsal ? repeat : ''].join('/');
    const runs = groups.get(id) ?? [];
    if (runs.some((r) => r.repeat === repeat)) throw Error('Duplicate run');
    runs.push(row);
    groups.set(id, runs);
  }
  const size = { calibration: 18, confirmatory: 1240, pilot: 25 }[phase];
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
const layouts = ['article', 'sidebar', 'overlay', 'map', 'other', 'blank'];
const chrome = ['none', 'nav-controls', 'scale-single', 'scale-dual', 'other'];
const views = ['desktop', 'phone'];
const families = ['imperative', 'declarative'];

// A v1 "cue" replaced the layout. Do not infer a layout or chrome from it.
function decode(answer) {
  if (answer === 'cue') return { layout: 'unclassified', explicitCue: 'branding' };
  if (layouts.includes(answer)) return { layout: answer, explicitCue: 'none' };
  if (
    answer &&
    typeof answer === 'object' &&
    !Array.isArray(answer) &&
    layouts.includes(answer.layout) &&
    ['none', 'branding'].includes(answer.explicitCue) &&
    chrome.includes(answer.chrome) &&
    (answer.note === undefined || typeof answer.note === 'string') &&
    Object.keys(answer).every((field) =>
      ['layout', 'explicitCue', 'chrome', 'note'].includes(field),
    )
  )
    return answer;
}

function table(values) {
  const result = {};
  for (const view of views) {
    result[view] = {};
    for (const family of families)
      result[view][family] = Object.fromEntries(values.map((v) => [v, 0]));
  }
  return result;
}

// Keep diagnostics private. Each count is a frame, but recurrence needs distinct tasks.
export function checkCues(rows) {
  const summary = {
    layouts: table([...layouts, 'unclassified']),
    chrome: table(chrome),
    warnings: [],
    failures: [],
  };
  const { failures } = summary;
  const tasks = new Map();
  if (!rows.length) failures.push('Missing inspection');
  for (const row of rows) {
    const family = row.condition === 'C1' ? 'imperative' : 'declarative';
    const run = [row.task, row.model, row.condition, row.repeat].join('/');
    const seen = new Set();
    if (row.built && (row.missing || row.missingFrames?.length))
      failures.push('Missing frame ' + run);
    for (const view of views) {
      const hashes = row.reviewed?.[view];
      if (
        !Array.isArray(hashes) ||
        hashes.length < 2 ||
        !Array.isArray(row[view]) ||
        hashes.length !== row[view].length
      )
        failures.push('Review raster first ' + run + '/' + view);
      if (!Array.isArray(hashes)) continue;
      for (const [i, hash] of hashes.entries()) {
        const frame = [run, view, i + 1].join('/');
        if (row.built && seen.has(hash)) failures.push('Repeated review frame ' + frame);
        seen.add(hash);
        const answer = decode(row.visualReview?.[hash]);
        if (!answer || !/^[a-f0-9]{64}$/.test(hash)) {
          failures.push('Missing or invalid visual review ' + frame);
          continue;
        }
        if (answer.explicitCue !== 'none') failures.push('Flagged visible authoring cue ' + frame);
        if (row.built && answer.layout === 'blank') failures.push('Blank frame ' + frame);
        for (const [field, value] of [
          ['layouts', answer.layout],
          ['chrome', answer.chrome],
        ]) {
          if (!value) continue;
          summary[field][view][family][value]++;
          const key = [field, view, value].join('/');
          if (!tasks.has(key)) tasks.set(key, new Set());
          tasks.get(key).add(row.task);
        }
      }
    }
  }
  compareFamilies(summary, tasks);
  if (failures.length) throw Object.assign(Error(failures.join('\n')), { summary });
  return summary;
}

function compareFamilies(summary, tasks) {
  const { warnings, failures } = summary;
  for (const view of views) {
    for (const field of ['layouts', 'chrome']) {
      const { imperative, declarative } = summary[field][view];
      for (const value of Object.keys(imperative)) {
        if (['blank', 'none', 'unclassified'].includes(value)) continue;
        const key = view + '/' + value;
        if (imperative[value] && declarative[value]) {
          if (field === 'chrome') continue;
          const share = (counts) =>
            counts[value] / Object.values(counts).reduce((a, b) => a + b, 0);
          const a = share(imperative),
            b = share(declarative);
          if (Math.max(a, b) >= 0.75 && Math.min(a, b) <= 0.25)
            warnings.push('Shared but skewed layout: ' + key);
        } else if (tasks.get(field + '/' + key)?.size > 1) {
          if (field === 'layouts')
            failures.push('Recurring layout reveals production family: ' + key);
          else warnings.push('Family-exclusive chrome: ' + key);
        }
      }
    }
  }
}

export function build(input, dir, phase, inspection = false) {
  const rows = shuffle(select(input, phase, inspection));
  if (!inspection) {
    if (rows.some((row) => row.metadataOnly)) throw Error('Rehearsal only. No ratings.');
    checkCues(rows);
  }
  const probe = phase === 'rehearsal' ? new Set() : guesses(rows);
  const key = {};
  mkdirSync(dir);
  const publicDir = join(dir, 'review');
  mkdirSync(publicDir);
  const entries = rows.map((row) => {
    const id = randomUUID();
    const files = [];
    for (const view of views) {
      const captures = row[view];
      const minimum = row.built && ['calibration', 'confirmatory'].includes(phase) ? 5 : 2;
      if (!Array.isArray(captures) || captures.length < minimum)
        throw Error('Both viewports and transitions required');
      if (!Array.isArray(row.reviewed?.[view]) || row.reviewed[view].length !== captures.length)
        throw Error('Review raster for each frame first');
      for (const [index, path] of captures.entries()) {
        const image = pixels(readFileSync(path));
        if (row.reviewed[view][index] !== sha256(image))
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
  writeFileSync(join(publicDir, 'CREDITS.md'), credits(phase));
  writePage(
    publicDir,
    inspection ? inspect : review,
    inspection ? { entries } : { entries, scale },
  );
}

// This pass has no scores or production guesses. Only the private key maps
// the random file names to digests and experimental assignments.
function inspect({ entries }, save) {
  const { document, FormData } = globalThis;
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
      '</header><img><form autocomplete="off">' +
      '<label>Which layout is visible?<select name="layout" required><option value="">Choose</option><option value="article">Article</option><option value="sidebar">Sidebar or split panel</option><option value="overlay">Card, caption or sheet over a map</option><option value="map">Map only</option><option value="other">Other</option><option value="blank">Blank</option></select></label>' +
      '<label>Does a name, logo or watermark explicitly identify a tool, library, platform, author, AI system or experimental arm?<select name="explicitCue" required><option value="">Choose</option><option value="none">No</option><option value="branding">Yes</option></select></label>' +
      '<label>Which unbranded map controls are visible? If a distance scale is visible, choose one unit system or both metric and imperial. Otherwise choose navigation controls for zoom buttons (+/−), a compass or a north arrow, other for another widget such as a slider, or none. Note any additional controls below.' +
      '<select name="chrome" required><option value="">Choose</option><option value="none">None</option><option value="nav-controls">Navigation controls</option><option value="scale-single">Scale with one unit system</option><option value="scale-dual">Metric and imperial scale</option><option value="other">Other controls</option></select></label>' +
      '<label>Optional note<input name="note"></label><button type="submit">Continue</button></form>';
    const image = main.querySelector('img');
    image.src = file;
    image.alt = view + ' frame';
    main.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const answer = Object.fromEntries(new FormData(e.currentTarget));
      if (!answer.note) delete answer.note;
      answers[file] = answer;
      show(i + 1);
      globalThis.scrollTo(0, 0);
    };
  }
  show(0);
}

export function reviewedRows(key, answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers))
    throw Error('Invalid inspection');
  const files = new Set();
  const rows = Object.values(key);
  if (rows.some((r) => r.phase === 'rehearsal')) select(rows, 'rehearsal', true);
  if (rows.some((r) => r.phase === 'pilot')) select(rows, 'pilot', true);
  const reviewed = rows.map((row) => {
    const visualReview = {};
    const index = { desktop: 0, phone: 0 };
    for (const { file, view } of row.files) {
      if (!views.includes(view) || typeof file !== 'string' || files.has(file))
        throw Error('Invalid or duplicate inspection file');
      files.add(file);
      const hash = row.reviewed[view][index[view]++];
      if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid inspection digest');
      const answer = answers[file];
      if (
        Object.hasOwn(visualReview, hash) &&
        ['layout', 'explicitCue', 'chrome'].some(
          (field) => decode(visualReview[hash])?.[field] !== decode(answer)?.[field],
        )
      )
        throw Error('Inconsistent inspection for the same raster');
      visualReview[hash] = answer;
    }
    if (views.some((view) => index[view] !== row.reviewed[view].length))
      throw Error('Missing inspection file');
    return { ...row, visualReview };
  });
  if (Object.keys(answers).some((file) => !files.has(file)))
    throw Error('Unexpected inspection file');
  return reviewed;
}

function review({ entries, scale }, save) {
  const { document, FormData, crypto } = globalThis;
  const main = document.querySelector('main');
  main.className = 'wide';
  const storageKey = 'blind-review-state:' + (entries[0]?.id ?? 'empty') + ':' + entries.length;
  let rater = crypto.randomUUID();
  let responses = [];
  let startIndex = 0;
  const lookup = new Map(entries.map((item) => [item.id, item]));
  // Generate a fresh order once per rater. Resume only a complete permutation of this pack.
  for (let i = entries.length - 1; i > 0; i--) {
    const bound = 2 ** 32 - (2 ** 32 % (i + 1));
    let word;
    do {
      word = crypto.getRandomValues(new Uint32Array(1))[0];
    } while (word >= bound);
    const j = word % (i + 1);
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  try {
    const saved = globalThis.localStorage?.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        typeof parsed.rater === 'string' &&
        Array.isArray(parsed.responses) &&
        Array.isArray(parsed.order) &&
        parsed.order.length === lookup.size &&
        new Set(parsed.order).size === lookup.size &&
        parsed.order.every((id) => lookup.has(id)) &&
        Number.isInteger(parsed.index) &&
        parsed.index >= 0 &&
        parsed.index <= lookup.size + entries.filter((e) => e.guess).length &&
        parsed.responses.length === Math.min(parsed.index, lookup.size) &&
        parsed.responses.every((r, i) => r.id === parsed.order[i])
      ) {
        entries = parsed.order.map((id) => lookup.get(id));
        rater = parsed.rater;
        responses = parsed.responses;
        startIndex = Number.isInteger(parsed.index) ? parsed.index : responses.length;
      }
    }
  } catch {
    /* Restricted or unavailable storage falls back to in-memory state. */
  }
  function persist(index) {
    try {
      globalThis.localStorage?.setItem(
        storageKey,
        JSON.stringify({ rater, responses, index, order: entries.map((item) => item.id) }),
      );
    } catch {
      /* Ignore storage quota or security errors. */
    }
  }
  // Keep production categories out of the scoring task until all scores are locked.
  const probes = entries.filter((item) => item.guess);
  function show(index) {
    const guessing = index >= entries.length;
    const item = guessing ? probes[index - entries.length] : entries[index];
    if (!item) {
      main.innerHTML = '<h1>Review complete</h1><button class="action">Save ratings</button>';
      main.querySelector('button').onclick = () => {
        save({ rater, responses });
        try {
          globalThis.localStorage?.removeItem(storageKey);
        } catch {
          /* Ignore storage errors. */
        }
      };
      return;
    }
    main.innerHTML =
      '<header>Specimen ' +
      (index + 1) +
      ' of ' +
      entries.length +
      '</header><h1>Review the sequence</h1><article></article><form autocomplete="off"><p>Score each dimension from zero (absent or misleading) through half credit (usable with a material defect) to full credit (clear and consistent). Use whole points. Judge only what the frames show.</p></form>';
    for (const view of ['desktop', 'phone']) {
      const frames = item.files.filter((f) => f.view === view);
      const panel = document.createElement('section');
      panel.innerHTML =
        '<h2></h2><p>Scroll samples in capture order. Use the slider to inspect transitions. Playback speed is illustrative.</p><img><input type="range" min="1" value="1"><output></output> <button type="button">Replay</button>';
      panel.querySelector('h2').textContent = view === 'phone' ? 'Phone' : 'Desktop';
      const img = panel.querySelector('img');
      const slider = panel.querySelector('input');
      const button = panel.querySelector('button');
      slider.setAttribute('aria-label', view + ' frame');
      slider.max = frames.length;
      const showFrame = (i) => {
        img.src = frames[i].file;
        img.alt = view + ' frame ' + (i + 1);
        panel.querySelector('output').textContent = i + 1 + ' / ' + frames.length;
        slider.value = i + 1;
      };
      let timer;
      function stop() {
        globalThis.clearInterval(timer);
        timer = undefined;
        button.textContent = 'Replay';
      }
      slider.oninput = () => {
        stop();
        showFrame(Number(slider.value) - 1);
      };
      button.onclick = () => {
        if (timer !== undefined) {
          stop();
          return;
        }
        showFrame(0);
        button.textContent = 'Pause';
        timer = globalThis.setInterval(() => {
          if (!panel.isConnected || Number(slider.value) >= frames.length) stop();
          else showFrame(Number(slider.value));
        }, 400);
      };
      showFrame(0);
      main.querySelector('article').append(panel);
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
        persist(index + 1);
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
      persist(index + 1);
      show(index + 1);
      globalThis.scrollTo(0, 0);
    };
  }
  persist(startIndex);
  show(startIndex);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [file, dir, phase, inspection, answers] = process.argv.slice(2);
  if (file === '--cues') {
    const rows = reviewedRows(JSON.parse(readFileSync(dir)), JSON.parse(readFileSync(phase)));
    let summary;
    try {
      summary = checkCues(rows);
    } catch (error) {
      if (!error.summary) throw error;
      summary = error.summary;
      process.exitCode = 1;
    }
    process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  } else if (inspection && inspection !== '--inspect') {
    const input = JSON.parse(readFileSync(file));
    const inspected = reviewedRows(
      JSON.parse(readFileSync(inspection)),
      JSON.parse(readFileSync(answers)),
    );
    const id = (r) => [r.phase, r.task, r.model, r.condition, r.repeat].join('/');
    const codes = new Map(inspected.map((r) => [id(r), r.visualReview]));
    if (inspected.some((r) => r.metadataOnly || r.phase === 'rehearsal'))
      throw Error('Rehearsal only. No ratings.');
    checkCues(inspected);
    build(
      input.map((row) => ({ ...row, visualReview: codes.get(id(row)) })),
      dir,
      phase,
    );
  } else build(JSON.parse(readFileSync(file)), dir, phase, inspection === '--inspect');
}
