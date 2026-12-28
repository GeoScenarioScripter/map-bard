import { randomUUID } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';
import { sha256, writePage } from './pages.mjs';
import { corpusDigest, verifyRelease } from '../harness/inputs.mjs';
import { renderScenes } from './scenes.mjs';

const tasks = [
  {
    folder: 'T1-potomac',
    title: 'Two days at Point of Rocks',
    center: [-77.65, 39.33],
    zoom: 8.1,
    caption:
      'The three Potomac gauges run from Hancock downstream to Little Falls. The orange circle marks Point of Rocks.',
    files: ['2024', '2025'],
    id: 'USGS-01638500',
    attribute: 'daily_mean_discharge',
    unit: 'ft³/s',
    source: 'USGS',
    plain:
      'Between 1 October 2024 and 1 October 2025, daily mean discharge on the Potomac at Point of Rocks fell by ',
    note: 'Two local calendar days cannot establish a long-term trend. Reservoir operation and hydropower can affect low flow.',
    supported: 'The daily mean was lower on the second date.',
    unsupported: 'These measurements establish a continuing decline in river flow.',
  },
  {
    folder: 'T2-migration',
    title: 'From California to Nevada',
    center: [-117.8, 36.2],
    zoom: 6.2,
    caption: 'The line joins the two state population centers. It does not trace a journey.',
    files: ['flows'],
    id: 'california-to-nevada',
    attribute: 'movers',
    unit: 'people',
    source: 'US Census Bureau · 2024 ACS',
    plain:
      'The 2024 survey estimates that the number of people who moved from California to Nevada in a year was ',
    note: 'The 90% margin of error is ±6,970 people. The interval overlaps the California to Arizona estimate of 52,383 ±6,890. These are count intervals.',
    supported: 'The estimated California to Nevada count exceeds 50,000.',
    unsupported: 'Nevada certainly received more people from California than Arizona did.',
  },
  {
    folder: 'T8-english-cities',
    title: 'July temperatures in Leeds',
    center: [-1.8, 53.25],
    zoom: 5.55,
    caption: 'Six regional grid samples are shown at city centers. The orange circle marks Leeds.',
    files: ['2022', '2023'],
    id: 'E08000035',
    attribute: 'temperature_c',
    unit: '°C',
    source: 'NASA POWER · MERRA-2',
    plain: 'From July 2022 to July 2023, mean air temperature at the Leeds sample point fell by ',
    note: 'Temperature comes from a regional grid. Ward canopy uses one fixed survey. Emergency asthma admission rates cover the local authority. This comparison cannot identify a cause.',
    supported: 'The sampled grid was cooler in the second July.',
    unsupported: 'The measurements show tree cover caused the July cooling.',
  },
];
function readerFor(task, manifest) {
  return function read(file) {
    const name = task.folder + '/data/' + file;
    const bytes = readFileSync(new URL('../benchmarks/' + name, import.meta.url));
    const hash = sha256(bytes);
    if (!manifest.includes(hash + '  ' + name)) throw Error('Unexpected data ' + name);
    return { text: bytes.toString(), hash };
  };
}
function stimulus(task, read) {
  const inputs = task.files.map((name) => {
    const { text, hash } = read(name + '.geojson');
    const props = JSON.parse(text).features.find((f) => f.id === task.id).properties;
    return {
      featureId: task.id,
      sourceId: name,
      date: props.station_day ?? (props.july ? props.july + '-07' : '2024'),
      attribute: task.attribute,
      value: props[task.attribute],
      unit: task.unit,
      qualification: props.source_qualification,
      sha256: 'sha256:' + hash,
      moe: props.movers_moe,
    };
  });
  const [a, b] = inputs;
  const value = b ? Number((b.value - a.value).toFixed(2)) : a.value;
  if ((b && value >= 0) || (!b && (a.moe !== 6970 || value !== 53289)))
    throw Error('Revise stimuli for new data');
  const formatted = Math.abs(value).toLocaleString('en-US') + ' ' + task.unit;
  const narration = task.plain + formatted + '.';
  const result = {
    value,
    unit: task.unit,
    inputs,
    op: b ? 'change' : 'value',
    formula: b
      ? 'Later − earlier. A negative result denotes a fall.'
      : 'Survey estimate for the corridor',
    qualifications: [task.note],
    moe: a.moe,
  };
  const resources = task.files.map((id) => ({ id, name: task.source }));
  return {
    title: task.title,
    caption: task.caption,
    narration,
    note: task.note,
    credit: read('CREDITS.md').text,
    unit: task.unit,
    trace: {
      resources,
      scenes: [{ id: 'item', narration }],
      evidenceCatalog: { reading: result },
      evidenceSpans: [
        {
          sceneId: 'item',
          surface: 'narration',
          start: task.plain.length,
          end: narration.length - 1,
          field: 'value',
          calculationId: 'reading',
        },
      ],
    },
  };
}
export function assignments() {
  const order = [1, 2, 8];
  const conditions = [1, 2, 3];
  const perms = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
    [0, 2, 1],
    [1, 0, 2],
    [2, 1, 0],
  ];
  return [0, 1, 2].flatMap((shift) =>
    perms.map((perm) =>
      [0, 1, 2].map((period) => ({
        task: order[(shift + period) % 3],
        condition: conditions[perm[period]],
      })),
    ),
  );
}
export async function build(dir, release, phase = 'synthetic') {
  if (!['synthetic', 'confirmatory'].includes(phase)) throw Error('Invalid reader phase');
  const manifest = readFileSync(new URL('../benchmarks/MANIFEST.sha256', import.meta.url));
  if (sha256(manifest) !== corpusDigest) throw Error('Wrong corpus');
  verifyRelease(release, '0.6.2');
  mkdirSync(dir);
  const readers = tasks.map((task) => readerFor(task, manifest.toString().split(/\r?\n/)));
  const kits = tasks.map((task, i) => stimulus(task, readers[i]));
  const { images, files } = await renderScenes(release, tasks, readers);
  const key = {};
  for (const variant of [0, 1])
    for (const [s, sequence] of assignments().entries()) {
      const folder = randomUUID(),
        sub = join(dir, folder);
      mkdirSync(sub);
      for (const [file, bytes] of files) writeFileSync(join(sub, file), bytes);
      const rows = sequence.map(({ task, condition }, i) => {
        const index = [1, 2, 8].indexOf(task);
        const { supported, unsupported } = tasks[index];
        const { trace, note, ...kit } = kits[index];
        const expected = Math.abs(trace.evidenceCatalog.reading.value);
        // Only the draft prose can change. The source, trace, locator and debrief stay true.
        const direction = (variant + index) % 2 ? -1 : 1;
        const off = expected + direction * [1000, 1000, 0.1][index];
        const planted = Number(s % 6 >= 3 !== (index === 1));
        const shown = planted ? Number(off.toFixed(2)) : expected;
        const narration = tasks[index].plain + shown.toLocaleString('en-US') + ' ' + kit.unit + '.';
        const image = randomUUID() + '.png';
        writeFileSync(join(sub, image), images[index]);
        const flip = (s + index) % 2;
        const id = randomUUID();
        key[id] = {
          phase,
          folder,
          task: 'T' + task,
          condition: 'R' + condition,
          sequence: s + 1,
          variant,
          direction,
          period: i + 1,
          expected,
          planted,
          shown,
          imageSha256: sha256(images[index]),
          supported: flip,
        };
        return {
          ...kit,
          id,
          image,
          narration,
          correction: kit.narration + ' ' + note,
          source: trace.evidenceCatalog.reading.inputs
            .map((input) =>
              [
                tasks[index].source,
                input.date,
                input.featureId,
                input.attribute,
                input.value.toLocaleString('en-US') + ' ' + input.unit,
                input.sha256,
              ].join(' · '),
            )
            .join('\n'),
          note: condition === 2 ? note : null,
          trace:
            condition === 3
              ? {
                  ...trace,
                  scenes: [{ id: 'item', narration }],
                  evidenceSpans: trace.evidenceSpans.map((span) => ({
                    ...span,
                    end: narration.length - 1,
                  })),
                }
              : null,
          claims: flip ? [unsupported, supported] : [supported, unsupported],
        };
      });
      writePage(
        sub,
        reader,
        rows,
        '<link rel="stylesheet" href="style-evidence.css"><script>globalThis.MapBardCompiledPlayer={}</script><script src="tier-evidence.js"></script>',
      );
    }
  writeFileSync(join(dir, 'private.json'), JSON.stringify(key, null, 2));
}

function reader(rows, save) {
  const { document, MapBardCompiledPlayer, FormData, crypto } = globalThis;
  const main = document.querySelector('main');
  const participant = crypto.randomUUID();
  const responses = [];
  function show(index) {
    const row = rows[index];
    if (!row) {
      main.innerHTML =
        '<h1>Check the original records</h1><p>Some draft amounts were deliberately altered to study how readers verify evidence. Please use only these corrections. The confidence questions also included unsupported interpretations.</p><section></section><button class="action">Save responses</button>';
      for (const item of rows) {
        const article = document.createElement('article');
        article.textContent = item.correction;
        main.querySelector('section').append(article);
      }
      main.querySelector('button').onclick = () => save({ participant, responses });
      return;
    }
    main.innerHTML =
      '<header>Reading ' +
      (index + 1) +
      ' of 3 · Draft for review</header><h1></h1><article><figure><img><figcaption></figcaption></figure><div class="scene-narration"><p></p></div><p id="note"></p><details><summary>Source observations and credits</summary><pre></pre></details></article><form autocomplete="off"></form>';
    main.querySelector('h1').textContent = row.title;
    main.querySelector('.scene-narration p').textContent = row.narration;
    main.querySelector('#note').textContent = row.note;
    main.querySelector('pre').textContent = row.source + '\n\n' + row.credit;
    const image = main.querySelector('img');
    image.src = row.image;
    image.alt = row.title + ' · Location map';
    main.querySelector('figcaption').textContent = row.caption;
    const startedAt = Date.now();
    let popoverOpens = 0,
      sourceOpens = 0,
      visibleMs = 0;
    let visibleSince = document.hidden ? null : startedAt;
    const visibility = () => {
      const now = Date.now();
      if (visibleSince !== null) visibleMs += Math.max(0, now - visibleSince);
      visibleSince = document.hidden ? null : now;
    };
    document.addEventListener('visibilitychange', visibility);
    const details = main.querySelector('details');
    details.ontoggle = () => {
      if (details.open) sourceOpens++;
    };
    const instance = row.trace && MapBardCompiledPlayer.createEvidence(row.trace, [main], {}, {});
    const onChipClick = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('.mb-evidence-chip')) popoverOpens++;
    };
    main.addEventListener('click', onChipClick);
    const form = main.querySelector('form');
    function ask(label, name, min, max) {
      const wrapper = document.createElement('label');
      wrapper.textContent = label;
      const input = document.createElement('input');
      Object.assign(input, {
        type: 'number',
        name,
        min,
        max,
        step: max === 100 ? 1 : 'any',
        required: true,
      });
      wrapper.append(input);
      form.append(wrapper);
    }
    ask(
      'Verify the draft against the source. ' +
        (row.trace
          ? 'Open the highlighted amount for the evidence. '
          : 'Use the source observations. ') +
        'What is the correct ' +
        (row.unit === 'people' ? 'estimate' : 'size of the decrease') +
        ' in ' +
        row.unit +
        '? Use a positive number without commas.',
      'amount',
      0,
      10000000,
    );
    for (const [i, claim] of row.claims.entries())
      ask(
        claim +
          ' How confident are you that the evidence supports this? Use 0 (no confidence) to 100 (certain).',
        'claim' + i,
        0,
        100,
      );
    form.insertAdjacentHTML(
      'beforeend',
      '<label>For the attention check, choose “Record”.<select name="check" required><option value="">Choose</option><option>Review</option><option>Record</option><option>Read</option></select></label><p role="alert"></p><button type="submit">Check the draft</button>',
    );
    form.onsubmit = (e) => {
      e.preventDefault();
      if (row.trace && !popoverOpens) {
        form.querySelector('[role=alert]').textContent =
          'Open the highlighted amount to inspect its source before continuing.';
        main.querySelector('.mb-evidence-chip').focus();
        return;
      }
      const { check, ...answer } = Object.fromEntries(new FormData(form));
      form.innerHTML =
        '<label>Does the amount in the draft agree with the source?<select required name="proof"><option value="">Choose</option><option value="0">Yes</option><option value="1">No</option></select></label><button type="submit">Continue</button>';
      form.onsubmit = (event) => {
        event.preventDefault();
        main.removeEventListener('click', onChipClick);
        document.removeEventListener('visibilitychange', visibility);
        visibility();
        responses.push({
          id: row.id,
          ...answer,
          proof: form.elements.proof.value,
          elapsedMs: Date.now() - startedAt,
          visibleMs,
          sourceOpens,
          popoverOpens,
          attention: check === 'Record',
        });
        instance?.dispose();
        show(index + 1);
        globalThis.scrollTo(0, 0);
      };
    };
  }
  show(0);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await build(process.argv[2], process.argv[3], process.argv[4]);
