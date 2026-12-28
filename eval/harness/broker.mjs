import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { join, dirname } from 'node:path';
import process from 'node:process';
import {
  digest,
  external,
  inventory,
  json,
  read,
  save,
  verifyInstalled,
  verifyRelease,
} from './inputs.mjs';
import { runWorker } from './docker.mjs';

export const modes = {
  C1: null,
  C2: 'schema-only',
  'C2.5': 'evidence-only',
  C3: 'static',
  C4: 'full',
};
export function runtime(version = '0.6.0') {
  const dir = external(process.env.MAPBARD_RUNTIME);
  verifyRelease(dir, version);
  verifyInstalled(dir, version);
  // Pin the inventories independently of the consumer they describe. A rebuilt
  // inventory must not silently admit a different dependency tree or C1 kit.
  if (version !== '0.6.0') {
    assert.equal(
      digest(join(dir, 'installed.json')),
      version === '0.6.2'
        ? 'c26ede9c0a34a8a1f3810d4a7383573c05c3b24692b096bbeb5c3a652090ffb6'
        : 'c36fe92c00da16f10f27c9ffad107e3ef683f1b0ed4e105bad53ad974e6d4595',
      version + ' installation differs from the local freeze',
    );
    assert.equal(
      digest(join(dir, 'vendor.json')),
      '9543f76ea4ab17c22d2e86865c04384301d01213d855ab45d927a57bc4068b51',
      version + ' browser kit differs from the local freeze',
    );
  }
  for (const [folder, key] of [
    ['node_modules', 'installed'],
    ['vendor', 'vendor'],
  ])
    assert.deepEqual(inventory(join(dir, folder)), json(join(dir, key + '.json')));
  return dir;
}

export function kit(arm, dir, work) {
  const docs = {};
  const level = Object.keys(modes).indexOf(arm);
  assert(level >= 0);
  if (level === 0) {
    cpSync(join(dir, 'vendor'), join(work, 'vendor'), { recursive: true });
    docs['guide.md'] =
      'Write index.html with viewport width=device-width,initial-scale=1 and local JS/CSS. Include vendor/maplibre-gl.css and vendor/maplibre-gl.js (maplibregl 6.1), then vendor/maplibre-gl-worker.js and vendor/worker.js for file URLs. Optional vendor/deck.js (deck 9.4 including MapLibreOverlay), vendor/THREE.js (THREE 0.186.1 including GLTFLoader), vendor/inter.woff2, vendor/source-serif-4.woff2. Avoid fetch of local files on file URLs. Generate classic JS data with transform if needed. For a supplied GLB, embed its base64 in JS and pass the decoded ArrayBuffer to new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder).parse(...). check runs console, DOM and screenshot smoke tests.';
  } else {
    const base = join(dir, 'node_modules/mapbard/dist/skill');
    for (const local of readdirSync(base, { recursive: true })) {
      if (!local.endsWith('.md')) continue;
      const file = local.replaceAll('\\', '/');
      if (file === 'SKILL.md') continue;
      if (level < 3 && ['cartography.md', 'data-honesty.md', 'techniques.md'].includes(file))
        continue;
      let text = read(join(base, file))
        .replace(
          /<!-- mapbard:begin (\w+) -->([\s\S]*?)<!-- mapbard:end \1 -->/g,
          (_, key, body) => (level >= { evidence: 2, static: 3, visual: 4 }[key] ? body : ''),
        )
        .trim();
      // The public pack contains worked examples for development domains.
      // Keep syntax, with no benchmark coordinates, answers or fixture paths.
      if (file === 'references/linked-views.md')
        text = text.split('## Try a two-day comparison')[0];
      if (file === 'references/model.md')
        text = text
          .replace(/For the bundled MapBard turbine,[\s\S]*?Supply GLB/, 'Supply GLB')
          .replace(/This layer uses the Mill Run[\s\S]*?- Heading/, '\n\n- Heading');
      if (file === 'references/evidence-bindings.md')
        text = text
          .replace(
            /For the \[two-day comparison\][\s\S]*?Use `\{\{bind:id\}\}`/,
            'Change pairs use beforeSourceId, afterSourceId, featureId and attribute. Use `{{bind:id}}`',
          )
          .replaceAll('explain rocks', 'explain claim');
      text = text
        .replaceAll('Potomac gauges', 'Observation sites')
        .replaceAll('daily_mean_discharge', 'measured_value')
        .replaceAll('Daily mean discharge', 'Measured value');
      if (text) docs['skill/' + file] = text;
    }
    docs['resource.json'] = JSON.stringify({
      id: 'sample',
      kind: 'geojson',
      path: 'raw/sample.geojson',
      crs: 'EPSG:4326',
      featureId: { method: 'geojson-id', scope: 'source' },
      attributes: [
        {
          name: 'mass',
          observedType: 'number',
          inferredLevel: 'ratio',
          role: 'quantity',
          level: 'ratio',
          unit: 'kg',
        },
      ],
      attribution: { label: 'Replace with real source' },
    });
    docs['guide.md'] =
      'Write mapbard.json with formatVersion "0.3.0", id, title, intent, basemap {"provider":"none"} and resources {data:[], media:[]}. Write story.json with formatVersion "0.3.0", scenes and sharedScales. Read resource.json for generic data resource syntax and skill/format.md for layers. Register raw/ or transformed paths explicitly. Only broker tools work. check locks and runs check --mode ' +
      modes[arm] +
      (level === 4 ? ' --visual' : '') +
      '. ' +
      (level === 1
        ? 'Use literal narration.'
        : 'Use calculations and {{bind:id}} tokens. Read skill/references/evidence-bindings.md. explain takes a calculation id as path.');
  }
  return docs;
}

export function instructions(work, docs) {
  return [
    {
      role: 'system',
      content:
        'Create the requested offline story in at most 25 turns and 15 minutes. Each reply is exactly one JSON tool call. Use {"tool":"read","path":"...", "offset":0} for 5000 characters, {"tool":"write","path":"...","content":"..."} to replace one file, {"tool":"transform","content":"return {\'derived/data.json\': raw[\'source.geojson\']}"} for a JavaScript function body receiving raw (JSON files parsed by basename and text unchanged, GLB files as base64 strings) returning a map of derived/ files to strings or JSON values. Successful transforms replay in order on updated inputs. Use {"tool":"check"} to inspect errors and {"tool":"finish"} to submit files on disk. No shell. Do not modify inputs or use the network. All paths relative to project. ' +
        docs['guide.md'],
    },
    {
      role: 'user',
      content:
        read(join(work, 'intent.md')) +
        '\n' +
        read(join(work, 'quality-brief.md')) +
        '\nAvailable files\n' +
        [...Object.keys(inventory(work)), ...Object.keys(docs)].join('\n'),
    },
  ];
}

export function safePath(path) {
  return (
    typeof path === 'string' &&
    path.length <= 150 &&
    path
      .split('/')
      .every(
        (part) =>
          /^[a-zA-Z0-9_-][\w.-]*$/.test(part) &&
          !part.endsWith('.') &&
          !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),
      )
  );
}

function write(work, path, bytes) {
  assert(safePath(path), 'unsafe path');
  const file = join(work, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

export function edit(work, arm, { tool, path, content, offset }, docs) {
  if (tool === 'read') {
    if (!safePath(path) || !Number.isSafeInteger(offset ?? 0) || (offset ?? 0) < 0)
      return 'Invalid read';
    const file = join(work, path);
    const text = Object.hasOwn(docs, path)
      ? docs[path]
      : existsSync(file) && statSync(file).isFile() && !path.endsWith('.glb')
        ? read(file)
        : null;
    return text === null ? 'Missing or binary file' : text.slice(offset ?? 0, (offset ?? 0) + 5000);
  }
  if (
    tool === 'write' &&
    typeof content === 'string' &&
    safePath(path) &&
    !path.includes('/') &&
    (arm === 'C1'
      ? /\.(html|js|css|json|svg)$/.test(path)
      : ['mapbard.json', 'story.json'].includes(path)) &&
    !/^mapbard\.lock\.json$/i.test(path)
  ) {
    write(work, path, content);
    return 'Saved ' + path;
  }
  return 'Unavailable tool or invalid arguments. Write one root file or transform into derived/.';
}

export function transform(work, body, timeout, remaining = () => timeout) {
  if (typeof body !== 'string') return { ok: false, error: 'Expected JavaScript body' };
  let r;
  try {
    r = runWorker({
      work: join(work, 'raw'),
      script: 'transform.mjs',
      stdin: body,
      timeout: Math.min(30000, timeout),
    });
  } catch (error) {
    if (['ETIMEDOUT', 'ENOBUFS'].includes(error.code))
      return { ok: false, error: 'Transform exceeded time or output limit' };
    throw error;
  }
  if (r.status !== 0) return { ok: false, error: r.stderr.slice(0, 1500) };
  let files;
  try {
    files = Object.entries(JSON.parse(r.stdout));
  } catch {
    return { ok: false, error: 'Return a file map' };
  }
  if (
    !files.length ||
    files.length > 50 ||
    r.stdout.length > 8000000 ||
    files.some(([k]) => !/^derived\/[\w-]+\.(js|json|geojson|csv|txt)$/.test(k) || !safePath(k))
  )
    return { ok: false, error: 'Use derived/name.{js,json,geojson,csv,txt} within size limits' };
  if (remaining() <= 0) return { ok: false, error: 'Author deadline reached' };
  for (const [file, value] of files)
    write(work, file, typeof value === 'string' ? value : JSON.stringify(value));
  return { ok: true, files: files.map(([file]) => file) };
}

export function probe({ work, arm, target, operation = 'check', id, timeout = 360000 }) {
  const imperative = arm === 'C1';
  if (
    operation === 'explain' &&
    (!['C2.5', 'C3', 'C4'].includes(arm) ||
      typeof id !== 'string' ||
      !/^[\w][\w-]{0,127}$/.test(id))
  )
    return { ok: false, error: 'Unavailable or invalid explanation request' };
  const script = imperative ? 'verify-page.mjs' : 'compile-worker.mjs';
  const worker = runWorker({
    work,
    script,
    args: imperative ? [] : [modes[arm], operation, id ?? ''],
    timeout,
  });
  assert.equal(worker.status, 0, worker.stderr);
  const result = JSON.parse(worker.stdout);
  mkdirSync(target);
  if (imperative) {
    for (const observation of result.observations) {
      if (observation.screen)
        write(join(target), observation.width + '.png', Buffer.from(observation.screen, 'base64'));
      delete observation.screen;
    }
    if (operation === 'build' && !result.missing)
      cpSync(work, join(target, 'publication'), {
        recursive: true,
        filter: (src) => ![join(work, 'intent.md'), join(work, 'quality-brief.md')].includes(src),
      });
  } else {
    if (result.lock) write(target, 'mapbard.lock.json', result.lock);
    delete result.lock;
    for (const [file, body] of Object.entries(result.files ?? {}))
      write(join(target, 'publication'), file, Buffer.from(body, 'base64'));
    delete result.files;
  }
  save(join(target, 'result.json'), result);
  return result;
}
