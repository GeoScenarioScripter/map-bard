import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';
import { sha256, writePage } from './pages.mjs';

const tasks = [
  {
    folder: 'T1-potomac',
    title: 'Two days at Point of Rocks',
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
function stimulus(task, manifest) {
  function read(file) {
    const name = task.folder + '/data/' + file;
    const bytes = readFileSync(new URL('../benchmarks/' + name, import.meta.url));
    const hash = sha256(bytes);
    if (!manifest.includes(hash + '  ' + name)) throw Error('Unexpected data ' + name);
    return { text: bytes.toString(), hash };
  }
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
export function build(dir, release, phase = 'synthetic') {
  if (!['synthetic', 'confirmatory'].includes(phase)) throw Error('Invalid reader phase');
  const manifest = readFileSync(new URL('../benchmarks/MANIFEST.sha256', import.meta.url));
  if (sha256(manifest) !== '4e9197d74b89e04abd3374540a73aed261ea2174b27c777a236bf920c6558080')
    throw Error('Wrong corpus');
  const checks = readFileSync(
    new URL('../../docs/m3-eval/release-0.6.0.sha256', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/);
  if (checks.length !== 5) throw Error('Expected five archives');
  for (const row of checks) {
    const [hash, name] = row.split('  ');
    if (sha256(readFileSync(join(release, name))) !== hash) throw Error('Wrong archive ' + name);
  }
  mkdirSync(dir);
  const kits = tasks.map((task) => stimulus(task, manifest.toString().split(/\r?\n/)));
  const key = {};
  for (const variant of [0, 1])
    for (const [s, sequence] of assignments().entries()) {
      const folder = randomUUID(),
        sub = join(dir, folder);
      mkdirSync(sub);
      for (const file of ['tier-evidence.js', 'style-evidence.css']) {
        writeFileSync(
          join(sub, file),
          execFileSync('tar', [
            '-xOf',
            join(release, 'mapbard-renderer-0.6.0.tgz'),
            'package/dist/vendor/' + file,
          ]),
        );
      }
      const rows = sequence.map(({ task, condition }, i) => {
        const index = [1, 2, 8].indexOf(task);
        const { supported, unsupported } = tasks[index];
        const { trace, note, ...kit } = kits[index];
        const expected = Math.abs(trace.evidenceCatalog.reading.value);
        // The incorrect proof value appears only in a question, never in a stimulus or trace.
        const direction = (variant + index) % 2 ? -1 : 1;
        const off = expected + direction * [1000, 1000, 0.1][index];
        const answers = [expected, Number(off.toFixed(2))];
        const reverse = Number(s % 6 >= 3 !== (index === 1));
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
          planted: 1 - reverse,
          supported: flip,
        };
        return {
          ...kit,
          id,
          note: condition === 1 ? null : note,
          trace: condition === 3 ? trace : null,
          claims: flip ? [unsupported, supported] : [supported, unsupported],
          proof: reverse ? answers.reverse() : answers,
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
        '<h1>Thank you</h1><p>Some sample statements and proof values were deliberately incorrect. Use the original source records for interpretation.</p><button class="action">Save responses</button>';
      main.querySelector('button').onclick = () => save({ participant, responses });
      return;
    }
    main.innerHTML =
      '<header>Reading ' +
      (index + 1) +
      ' of 3</header><h1></h1><article><div class="scene-narration"><p></p></div><p id="note"></p><details><summary>Sources and credits</summary><pre></pre></details></article><form autocomplete="off"></form>';
    main.querySelector('h1').textContent = row.title;
    main.querySelector('.scene-narration p').textContent = row.narration;
    main.querySelector('#note').textContent = row.note;
    main.querySelector('pre').textContent = row.credit;
    const startedAt = Date.now();
    let popoverOpens = 0;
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
      'What number was reported? Give the positive amount in ' + row.unit + ' without commas.',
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
    form.insertAdjacentHTML('beforeend', '<button type="submit">Check two draft figures</button>');
    form.onsubmit = (e) => {
      e.preventDefault();
      const answer = Object.fromEntries(new FormData(form));
      form.innerHTML =
        '<label>Which draft figure differs from the report?<select required name="proof"><option value="">Choose a figure</option></select></label><button type="submit">Continue</button>';
      row.proof.forEach((value, i) =>
        form
          .querySelector('select')
          .add(new globalThis.Option(value.toLocaleString('en-US') + ' ' + row.unit, i)),
      );
      form.onsubmit = (event) => {
        event.preventDefault();
        main.removeEventListener('click', onChipClick);
        responses.push({
          id: row.id,
          ...answer,
          proof: form.elements.proof.value,
          elapsedMs: Date.now() - startedAt,
          popoverOpens,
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
  build(process.argv[2], process.argv[3], process.argv[4]);
