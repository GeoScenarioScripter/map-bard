// Run after pnpm -r build. Refuse to merge a new atlas into an existing directory.
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';
import { compileProject, critiqueProject, loadProjectAny } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { editions } from '../atlas/editions.mjs';
import { cover } from '../atlas/covers.mjs';
import { indexPage } from '../atlas/index.mjs';

const examples = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(process.argv[2] ?? 'out/atlas');
function unwrap(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics, null, 2));
  return result.value;
}

const stories = [];
for (const edition of editions) {
  const { id } = edition;
  const project = unwrap(await loadProjectAny(join(examples, 'projects', id)));
  const story = unwrap(compileProject(project, STAGE1_CAPABILITIES, { offline: true }));
  const diagnostics = critiqueProject(project, story);
  for (const d of diagnostics) console.warn(`${id} · ${d.code} · ${d.message}`);
  if (diagnostics.some((d) => d.severity === 'error') || story.requiredNetwork.length)
    throw new Error(`Cannot publish ${id} offline`);
  const { dataBytes, input, resolvedAssets } = project;
  const bundle = unwrap(
    renderCompiled(story, { currentInput: input, dataBytes, assets: resolvedAssets }),
  );
  const sources = Object.fromEntries(
    dataBytes.map(({ id, bytes }) => [id, JSON.parse(new TextDecoder().decode(bytes)).features]),
  );
  const svg = cover(edition, sources);
  const verification = {
    input: story.input,
    offline: true,
    requiredNetwork: [],
    requiredHosts: [],
    compilerVersion: story.compilerVersion,
  };
  stories.push({ ...edition, title: story.title, bundle, verification, svg });
}

await mkdir(dirname(out), { recursive: true });
await mkdir(out);
for (const { id, bundle, verification, svg } of stories) {
  const path = join(out, id);
  unwrap(await writeCompiledBundle(bundle, path));
  await writeFile(join(path, 'verification.json'), JSON.stringify(verification, null, 2) + '\n');
  await writeFile(join(out, id + '.svg'), svg);
}
for (const file of ['atlas.css', 'browse.js'])
  await copyFile(join(examples, 'atlas', file), join(out, file));
await writeFile(join(out, 'index.html'), indexPage(stories));
console.log(`Built ${stories.length} offline stories in ${join(out, 'index.html')}`);
