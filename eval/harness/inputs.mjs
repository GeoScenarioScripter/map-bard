import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const here = dirname(fileURLToPath(import.meta.url));
export const repo = resolve(here, '../..');
export const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const digest = (path) => hash(readFileSync(path));
export const read = (path) => readFileSync(path, 'utf8');
export const json = (path) => JSON.parse(read(path));
export const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');

export function external(path) {
  let check = resolve(path);
  while (!existsSync(check)) {
    assert.notEqual(dirname(check), check, 'missing volume');
    check = dirname(check);
  }
  for (let dir = realpathSync(check); ; dir = dirname(dir)) {
    assert(!existsSync(join(dir, '.git')), 'use a fresh path outside all git repositories');
    if (dirname(dir) === dir) break;
  }
  return resolve(path);
}

export function inventory(root) {
  const result = {};
  for (const relative of readdirSync(root, { recursive: true }).sort()) {
    const file = join(root, relative);
    const stat = lstatSync(file);
    assert(!stat.isSymbolicLink(), 'links not allowed');
    if (stat.isDirectory()) continue;
    assert(stat.isFile());
    result[relative.replaceAll('\\', '/')] = digest(file);
  }
  return result;
}

function manifest(path) {
  return Object.fromEntries(
    read(path)
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [sha, file] = line.split('  ');
        assert.match(sha, /^[0-9a-f]{64}$/);
        return [file, sha];
      }),
  );
}

const packages = [
  'mapbard',
  '@mapbard/core',
  '@mapbard/renderer',
  '@mapbard/schema',
  '@mapbard/knowledge',
];

export function verifyRelease(dir, version = '0.6.0') {
  assert(['0.6.0', '0.6.1', '0.6.2'].includes(version), 'unsupported runtime release');
  const expected = manifest(join(repo, 'docs/m3-eval/release-' + version + '.sha256'));
  assert.equal(Object.keys(expected).length, packages.length);
  for (const name of packages) {
    const file = name.replace('@', '').replace('/', '-') + '-' + version + '.tgz';
    assert(Object.hasOwn(expected, file), 'missing archive digest for ' + file);
    assert.equal(digest(join(dir, file)), expected[file], file);
  }
  return expected;
}

export function verifyInstalled(dir, version = '0.6.0') {
  for (const name of packages)
    assert.equal(json(join(dir, 'node_modules', name, 'package.json')).version, version, name);
}

export const corpusDigest = '45b282f9e8b794be31c644ac61db9bf5f22a63a9f4871a9a9101429691de7be5';
export function verifyCorpus(task) {
  const root = join(repo, 'eval/benchmarks');
  const path = join(root, 'MANIFEST.sha256');
  assert.equal(digest(path), corpusDigest);
  const files = manifest(path);
  assert.match(task, /^T(?:[1-9]|[12]\d|3[01])$/);
  const folder = Object.keys(files)
    .find((file) => file.startsWith(task + '-'))
    .split('/')[0];
  for (const [file, sha] of Object.entries(files))
    assert.equal(digest(join(root, file)), sha, file);
  // Copy by allow-list, never by recursive directory selection.
  const author = Object.keys(files)
    .filter((file) => file.startsWith(folder + '/'))
    .map((file) => file.slice(folder.length + 1))
    .filter((file) => /^(intent\.md|quality-brief\.md|data\/[^/]+)$/.test(file));
  return {
    taskDir: join(root, folder),
    author,
    hashes: Object.fromEntries(
      author.map((file) => [file.replace(/^data\//, 'raw/'), files[folder + '/' + file]]),
    ),
  };
}

export function stage(task, work) {
  const { taskDir, author, hashes } = verifyCorpus(task);
  mkdirSync(work);
  mkdirSync(join(work, 'raw'));
  for (const file of author)
    cpSync(join(taskDir, file), join(work, file.replace(/^data\//, 'raw/')));
  const staged = inventory(work);
  assert.deepEqual(staged, hashes);
  return staged;
}
