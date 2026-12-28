// No model. Explicit Docker acceptance test separate from study data.
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { runtime, kit, edit, probe, transform } from './broker.mjs';
import { stage, repo, save, json, digest } from './inputs.mjs';
import { revise } from './run-drift.mjs';
import { authorDocs } from './references.mjs';

const version = process.argv[2] ?? '0.6.0';
const dir = runtime(version);
const prospective = version !== '0.6.0';
const browserKit = (site) => {
  const docs = kit('C1', dir, site);
  return prospective ? authorDocs(version === '0.6.2' ? 'M1' : 'P7', 'C1', docs) : docs;
};
const root = mkdtempSync(join(tmpdir(), 'ablation-test-'));
process.stdout.write(root + '\n');
const work = join(root, 'project');
const before = stage('T1', work);
const docs = browserKit(work);
const body = "return {'derived/map.js':'window.data='+JSON.stringify(raw['2025.geojson'])}";
assert(transform(work, body, 15000).ok);
edit(
  work,
  'C1',
  {
    tool: 'write',
    path: 'index.html',
    content:
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="vendor/maplibre-gl.css"><div id="map" style="width:320px;height:300px"></div>' +
      [
        'vendor/maplibre-gl',
        'vendor/maplibre-gl-worker',
        'vendor/worker',
        'vendor/deck',
        'vendor/THREE',
        'derived/map',
      ]
        .map((name) => '<script src="' + name + '.js"></script>')
        .join('') +
      `<script>if(!deck.Deck||!deck.MapLibreOverlay||!THREE.GLTFLoader||!data.features.length||!maplibregl.Map)throw Error("Missing vendor");
      const map=new maplibregl.Map({container:'map',center:data.features[0].geometry.coordinates.slice(0,2),zoom:8,
        style:{version:8,sources:{sites:{type:'geojson',data}},layers:[{id:'dots',type:'circle',source:'sites'}]}});
      map.on('error',e=>{throw e.error});
      map.once('idle',()=>{if(map.queryRenderedFeatures().length)document.body.append('Sites rendered')});
      </script>`,
  },
  docs,
);
const c1 = probe({ work, arm: 'C1', target: join(root, 'C1'), operation: 'build' });
assert(c1.ok, JSON.stringify(c1));
assert(
  c1.observations.every(
    (o) => o.dom.innerWidth === o.width && o.dom.text.includes('Sites rendered'),
  ),
  JSON.stringify(c1),
);
for (const [path, sha] of Object.entries(before)) assert.equal(digest(join(work, path)), sha);
// The prospective rehearsal exercises mesh decoding on development data only.
for (const task of prospective ? ['T3'] : ['T3', 'T9']) {
  const site = join(root, task);
  const hashes = stage(task, site);
  const guide = browserKit(site);
  const script =
    "return {'derived/mesh.js':'window.mesh='+JSON.stringify(raw[Object.keys(raw).find(f=>f.endsWith('.glb'))])}";
  assert(transform(site, script, 30000).ok);
  edit(
    site,
    'C1',
    {
      tool: 'write',
      path: 'index.html',
      content: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body>
    <script src="vendor/THREE.js"></script><script src="derived/mesh.js"></script>
    <script>
      new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder).parse(Uint8Array.from(atob(mesh),x=>x.charCodeAt(0)).buffer,'',g=>{
        g.scene.traverse(n=>{if(n.isMesh&&n.geometry.attributes.position.count>0)document.body.textContent='Loaded mesh'});
      },e=>{throw e});
    </script>`,
    },
    guide,
  );
  const result = probe({ work: site, arm: 'C1', target: join(root, task + '-check') });
  assert(
    result.ok &&
      result.observations.every(
        (o) => o.dom?.text === 'Loaded mesh' && o.dom.innerWidth === o.width,
      ),
    JSON.stringify(result),
  );
  for (const [path, sha] of Object.entries(hashes)) assert.equal(digest(join(site, path)), sha);
  process.stdout.write(task + ' mesh loaded offline in both viewports\n');
}
const project = join(root, 'trusted');
mkdirSync(project);
save(join(project, 'mapbard.json'), {
  formatVersion: '0.3.0',
  id: 'demo',
  title: 'Demo',
  intent: 'Test',
  basemap: { provider: 'none' },
  resources: { data: [], media: [] },
});
save(join(project, 'story.json'), {
  formatVersion: '0.3.0',
  scenes: [
    {
      id: 'start',
      title: 'Introduction',
      narration: 'Read this.',
      camera: { center: [0, 0], zoom: 2 },
      annotations: [],
      layers: [],
    },
  ],
  sharedScales: [],
});
const basic = probe({ work: project, arm: 'C2', target: join(root, 'C2'), operation: 'build' });
assert(basic.ok, JSON.stringify(basic));
assert.equal(basic.calls.at(-1).cliVersion, version);
const trusted = join(repo, 'examples/projects/potomac-evidence');
assert(!probe({ work: trusted, arm: 'C2', target: join(root, 'blocked') }).ok);
// An authored publication has no Ubuntu CI reference images.
const gallery = join(root, 'gallery');
cpSync(join(repo, 'fixtures/visual/gallery-evidence'), gallery, {
  recursive: true,
  filter: (path) => !path.endsWith('goldens'),
});
for (const arm of ['C2.5', 'C3', 'C4']) {
  const result = probe({
    work: arm === 'C4' ? gallery : trusted,
    arm,
    target: join(root, arm),
    operation: 'build',
  });
  assert(result.ok, JSON.stringify(result).slice(0, 2000));
  assert.equal(result.calls.at(-1).cliVersion, version);
  process.stdout.write(arm + ' ' + result.calls.at(-1).diagnostics.map((d) => d.code) + '\n');
}
const mutation = json(join(repo, 'eval/benchmarks/T1-potomac/mutations.json'));
const revised = join(root, 'revised');
cpSync(work, revised, { recursive: true });
revise(revised, mutation);
assert(transform(revised, body, 15000).ok);
assert.notEqual(digest(join(work, 'derived/map.js')), digest(join(revised, 'derived/map.js')));
process.stdout.write('All arm checks passed on trusted fixtures\n');
