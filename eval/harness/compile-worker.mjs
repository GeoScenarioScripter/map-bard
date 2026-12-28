// The public CLI build command always enables the full critic. Run only
// the permitted check, then publish through the installed public libraries.
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import process from 'node:process';
import { join } from 'node:path';
import { loadProjectV3, compileProject } from '@mapbard/core';
import { DiagnosticSchema } from '@mapbard/schema';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';

const [mode, operation, id] = process.argv.slice(2);
const dir = '/tmp/project';
cpSync('/work', dir, { recursive: true });
const calls = [];
function cli(...args) {
  const proc = spawnSync(
    process.execPath,
    ['/opt/runtime/node_modules/mapbard/dist/bin.js', '--json', '--limit', '1000', ...args],
    { cwd: dir, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  if (![0, 1].includes(proc.status)) throw new Error(proc.stderr + proc.stdout);
  const envelope = JSON.parse(proc.stdout);
  calls.push(envelope);
  return envelope.ok;
}

async function build() {
  const loaded = await loadProjectV3(dir);
  if (!loaded.ok) return loaded;
  const compiled = compileProject(loaded.value, STAGE1_CAPABILITIES, {
    offline: true,
    ...(mode === 'schema-only' && { mode }),
  });
  if (!compiled.ok) return compiled;
  const publication = renderCompiled(
    compiled.value,
    {
      currentInput: loaded.value.input,
      dataBytes: loaded.value.dataBytes,
      assets: loaded.value.resolvedAssets,
      modelBytes: (loaded.value.models ?? []).map((m) => ({ id: m.resource.id, bytes: m.bytes })),
    },
    calls.at(-1).cliVersion === '0.6.2' ? { blindEvaluation: true } : {},
  );
  if (!publication.ok) return publication;
  const out = '/tmp/publication';
  const written = await writeCompiledBundle(publication.value, out);
  if (!written.ok) return written;
  return {
    ok: true,
    files: Object.fromEntries(
      readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => {
          const file = join(e.parentPath, e.name);
          return [file.slice(out.length + 1), readFileSync(file, 'base64')];
        }),
    ),
  };
}

async function execute() {
  if (operation === 'stale') return { ok: cli('check', '--mode', mode) };
  let story, manifest;
  try {
    story = JSON.parse(readFileSync(join(dir, 'story.json')));
    manifest = JSON.parse(readFileSync(join(dir, 'mapbard.json')));
  } catch {
    return { ok: false, error: 'Write valid mapbard.json and story.json first.' };
  }
  if (manifest?.formatVersion !== '0.3.0' || story?.formatVersion !== '0.3.0')
    return { ok: false, error: 'Use formatVersion 0.3.0 in both files.' };
  if (
    mode === 'schema-only' &&
    (story.calculations !== undefined || /\{\{bind\b/.test(JSON.stringify(story)))
  )
    return {
      ok: false,
      error: 'Use literal narration. Calculations and bindings are unavailable.',
    };
  if (!cli('lock')) return { ok: false };
  if (operation === 'explain') return { ok: cli('explain', id) };
  const ok = cli('check', '--mode', mode, ...(mode === 'full' ? ['--visual'] : []));
  if (!ok || operation !== 'build') return { ok };
  return build();
}
const result = await execute();
const lock = join(dir, 'mapbard.lock.json');
const diagnostics = [...calls.flatMap((c) => c.diagnostics), ...(result.diagnostics ?? [])];
const malformed = diagnostics.filter((d) => !DiagnosticSchema.safeParse(d).success);
if (diagnostics.some((d) => d.code === 'VISUAL_BROWSER_MISSING'))
  throw new Error('Required browser unavailable');
process.stdout.write(
  JSON.stringify({
    ...result,
    calls,
    malformed,
    ...(existsSync(lock) && { lock: readFileSync(lock, 'utf8') }),
  }),
);
