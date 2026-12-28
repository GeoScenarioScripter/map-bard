import { calculateEvidence, verifyEvidence, stale } from '../evidence/calculate.js';
import { readLocalModel, modelShapeError } from './model-input.js';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, realpath, open, rename, rm, lstat } from 'node:fs/promises';
import { extname } from 'node:path';
import {
  CompiledSchema,
  LockV3Schema,
  ProjectV3Schema,
  StoryV3Schema,
  type ProjectV3,
  type StoryV3,
  type LockV3,
  LockV2Schema,
  ProjectV2Schema,
  StoryV2Schema,
  validateProject,
  type Diagnostic,
  type Compiled,
  type JsonValue,
  type LoadedProject,
  type LoadedModel,
  type LockV2,
  type ProjectV2,
  type Result,
  type StoryV2,
} from '@mapbard/schema';
import { ingestCsvText, ingestGeoJsonText } from '../inspect/index.js';
import { sha256 } from './fingerprint.js';
import { assertUniquePaths, existingProjectFile } from './paths.js';
import { failure } from './types.js';

const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();

function omitKeys<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key as K)),
  ) as Omit<T, K>;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

function textBytes(bytes: Uint8Array): Uint8Array {
  return encoder.encode(decoder.decode(bytes).replace(/\r\n?/g, '\n'));
}

function problem(
  code: Diagnostic['code'],
  artifact: Diagnostic['artifact'],
  path: Diagnostic['path'],
  message: string,
  remedy: string,
): Result<never> {
  return { ok: false, diagnostics: [failure(code, artifact, path, message, remedy)] };
}

function shapeError(
  artifact: Diagnostic['artifact'],
  issues: { path: (string | number)[]; message: string; code: string; keys?: string[] }[],
  version: Version = '0.2.0',
): Result<never> {
  return {
    ok: false,
    diagnostics: issues.map((issue) =>
      failure(
        issue.code === 'unrecognized_keys' ? 'FIELD_UNKNOWN' : 'VALUE_INVALID',
        artifact,
        issue.code === 'unrecognized_keys' ? [...issue.path, issue.keys?.[0] ?? ''] : issue.path,
        issue.message,
        'Correct the field to match format ' + version.slice(0, 3) + '.',
      ),
    ),
  };
}

/** Parse a V2 manifest for CLI registration and ordinary reads with the same model diagnostics. */
export function parseProjectManifestV2(raw: unknown): Result<ProjectV2> {
  if (!raw || typeof raw !== 'object' || !('formatVersion' in raw) || raw.formatVersion !== '0.2.0')
    return problem(
      'VERSION_UNSUPPORTED',
      'project',
      ['formatVersion'],
      'Project format version is unsupported.',
      'Use format 0.2 or migrate an older project explicitly.',
    );
  const parsed = ProjectV2Schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data, diagnostics: [] };
  const invalid = shapeError('project', parsed.error.issues);
  return { ok: false, diagnostics: invalid.diagnostics.map((d) => modelShapeError(d, raw)) };
}

export function parseProjectManifestV3(raw: unknown): Result<ProjectV3> {
  if (!raw || typeof raw !== 'object' || !('formatVersion' in raw) || raw.formatVersion !== '0.3.0')
    return problem(
      'VERSION_UNSUPPORTED',
      'project',
      ['formatVersion'],
      'Project format version is unsupported.',
      'Use format 0.3 or migrate explicitly.',
    );
  const parsed = ProjectV3Schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data, diagnostics: [] };
  return {
    ok: false,
    diagnostics: shapeError('project', parsed.error.issues, '0.3.0').diagnostics.map((d) =>
      modelShapeError(d, raw),
    ),
  };
}

type Version = '0.2.0' | '0.3.0';
type Lock = LockV2 | LockV3;
type Inputs = {
  credits?: NonNullable<LoadedProject['authoredEvidence']>['credits'];
  creditsSha256?: string;
  root: string;
  manifest: ProjectV2 | ProjectV3;
  story: StoryV2 | StoryV3;
  dataBytes: { id: string; bytes: Uint8Array }[];
  dataMap: Record<string, JsonValue>;
  assets: LoadedProject['resolvedAssets'];
  hashes: LockV2['inputs'];
  profiles: LockV2['profiles'];
  models: LoadedModel[];
  modelProfiles: NonNullable<LockV2['modelProfiles']>;
};

async function readInputs(
  root: string,
  version: Version,
  proposed?: Uint8Array,
): Promise<Result<Inputs>> {
  let projectRoot: string;
  try {
    projectRoot = await realpath(root);
  } catch {
    return problem(
      'RESOURCE_MISSING',
      'project',
      [],
      'Project directory is missing.',
      'Choose an existing directory.',
    );
  }
  let manifestBytes: Uint8Array;
  let storyBytes: Uint8Array;
  try {
    manifestBytes =
      proposed ?? textBytes(await readFile(await existingProjectFile(projectRoot, 'mapbard.json')));
    storyBytes = textBytes(await readFile(await existingProjectFile(projectRoot, 'story.json')));
  } catch {
    return problem(
      'RESOURCE_MISSING',
      'project',
      [],
      'mapbard.json or story.json is missing or unreadable.',
      'Provide both authored files inside the project.',
    );
  }
  let manifestRaw: unknown;
  let storyRaw: unknown;
  try {
    manifestRaw = JSON.parse(decoder.decode(manifestBytes));
    storyRaw = JSON.parse(decoder.decode(storyBytes));
  } catch {
    return problem(
      'VALUE_INVALID',
      'project',
      [],
      'Authored files contain invalid JSON.',
      'Repair mapbard.json and story.json.',
    );
  }
  const manifestParse =
    version === '0.3.0' ? parseProjectManifestV3(manifestRaw) : parseProjectManifestV2(manifestRaw);
  if (!manifestParse.ok) return manifestParse;
  if (
    !storyRaw ||
    typeof storyRaw !== 'object' ||
    !('formatVersion' in storyRaw) ||
    storyRaw.formatVersion !== version
  )
    return problem(
      'VERSION_UNSUPPORTED',
      'narrative',
      ['formatVersion'],
      'Story format version is unsupported.',
      'Use a story.json with formatVersion ' + version + '.',
    );
  const storyParse = (version === '0.3.0' ? StoryV3Schema : StoryV2Schema).safeParse(storyRaw);
  if (!storyParse.success) return shapeError('narrative', storyParse.error.issues, version);
  const manifest = manifestParse.value;
  const story = storyParse.data;
  const declarations = manifest.resources.models ?? [];
  try {
    assertUniquePaths([
      'mapbard.json',
      'story.json',
      'mapbard.lock.json',
      ...manifest.resources.data.map((r) => r.path),
      ...manifest.resources.media.flatMap((r) =>
        r.location.type === 'local' ? [r.location.path] : [],
      ),
    ]);
  } catch {
    return problem(
      'ASSET_PATH_INVALID',
      'project',
      ['resources'],
      'Resource paths are invalid or collide.',
      'Use distinct project-relative paths without traversal.',
    );
  }
  const allIds = [...manifest.resources.data, ...manifest.resources.media].map((r) => r.id);
  if (new Set(allIds).size !== allIds.length)
    return problem(
      'ID_DUPLICATE',
      'project',
      ['resources'],
      'Resource IDs must be unique across data and media.',
      'Assign a distinct ID to each resource.',
    );
  const models: LoadedModel[] = [];
  const diagnostics: Diagnostic[] = [];
  const ids = new Set(allIds);
  const paths = new Set(
    [
      ...manifest.resources.data.map((r) => r.path),
      ...manifest.resources.media.flatMap((r) =>
        r.location.type === 'local' ? [r.location.path] : [],
      ),
    ].map((p) => p.toLowerCase()),
  );
  for (const [index, resource] of declarations.entries()) {
    const { id: assetId, path } = resource;
    if (ids.has(assetId))
      return {
        ok: false,
        diagnostics: [
          failure(
            'ID_DUPLICATE',
            'project',
            ['resources', 'models', index, 'id'],
            'Duplicate resource ID.',
            'Use distinct IDs across data, media and models.',
            { assetId },
          ),
        ],
      };
    if (paths.has(path.toLowerCase()))
      return {
        ok: false,
        diagnostics: [
          failure(
            'ASSET_PATH_INVALID',
            'project',
            ['resources', 'models', index, 'path'],
            'Resource paths collide.',
            'Use distinct resource paths, even on case-insensitive systems.',
            { assetId },
          ),
        ],
      };
    ids.add(assetId);
    paths.add(path.toLowerCase());
    const model = await readLocalModel(projectRoot, resource, index);
    if (!model.ok) return model;
    models.push(model.value);
    diagnostics.push(...model.diagnostics);
  }
  // Consider notices alongside registered data and the raw inputs for derived data.
  // Keep the text out of publications and invalidate the lock on any edit.
  const credits: NonNullable<Inputs['credits']> = [];
  if (version === '0.3.0') {
    const paths = manifest.resources.data.map(
      ({ path }) => path.slice(0, path.lastIndexOf('/') + 1) + 'CREDITS.md',
    );
    if (paths.includes('derived/CREDITS.md')) paths.push('raw/CREDITS.md');
    for (const path of new Set(paths)) {
      try {
        const file = await existingProjectFile(projectRoot, path);
        if ((await lstat(file)).size > 256 * 1024) throw Error('Large notice');
        credits.push({ path, text: decoder.decode(textBytes(await readFile(file))) });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        return problem(
          'ASSET_PATH_INVALID',
          'project',
          [path],
          'Cannot read the source notice.',
          'Use a project-local UTF-8 CREDITS.md of at most 256 KiB.',
        );
      }
    }
  }
  const dataBytes: Inputs['dataBytes'] = [];
  const dataMap = Object.create(null) as Inputs['dataMap'];
  const assets: Inputs['assets'] = [];
  const profiles = Object.create(null) as Inputs['profiles'];
  const resources: LockV2['inputs']['resources'] = models.map(({ resource, sha256 }) => ({
    id: resource.id,
    sha256,
  }));
  for (const resource of manifest.resources.data) {
    let bytes: Uint8Array;
    try {
      bytes = textBytes(await readFile(await existingProjectFile(projectRoot, resource.path)));
    } catch {
      return problem(
        'RESOURCE_MISSING',
        'data',
        ['resources', 'data', resource.id, 'path'],
        `Data file ${resource.path} is missing or unreadable.`,
        'Keep the resource inside the project.',
      );
    }
    try {
      const text = decoder.decode(bytes);
      const ingested =
        resource.kind === 'geojson'
          ? ingestGeoJsonText(text, { id: resource.id, path: resource.path })
          : ingestCsvText(text, { id: resource.id, path: resource.path });
      const records = ingested.data.features.map((feature) => feature.properties ?? {});
      const attributeStats = Object.create(null) as LockV2['profiles'][string]['attributeStats'];
      for (const attribute of ingested.dataSource.profile.attributes) {
        const values = records
          .map((record) => record[attribute.name])
          .filter((value) => value !== null && value !== undefined && value !== '');
        let min = Infinity;
        let max = -Infinity;
        for (const value of values) {
          if (typeof value === 'number' && Number.isFinite(value)) {
            min = Math.min(min, value);
            max = Math.max(max, value);
          }
        }
        attributeStats[attribute.name] = {
          present: values.length,
          missing: records.length - values.length,
          ...(min !== Infinity ? { min, max } : {}),
        };
      }
      profiles[resource.id] = { ...ingested.dataSource.profile, attributeStats };
      dataMap[resource.id] = resource.kind === 'geojson' ? (JSON.parse(text) as JsonValue) : text;
    } catch {
      return problem(
        'VALUE_INVALID',
        'data',
        ['resources', 'data', resource.id],
        `Data file ${resource.path} cannot be profiled.`,
        'Repair the declared data format.',
      );
    }
    dataBytes.push({ id: resource.id, bytes });
    resources.push({ id: resource.id, sha256: sha256(bytes) });
  }
  for (const resource of manifest.resources.media) {
    if (resource.location.type === 'url') continue;
    const { path } = resource.location;
    let absolute: string;
    let bytes: Uint8Array;
    try {
      absolute = await existingProjectFile(projectRoot, path);
      bytes = await readFile(absolute);
    } catch {
      return problem(
        'RESOURCE_MISSING',
        'media',
        ['resources', 'media', resource.id, 'location'],
        `Media file ${path} is missing or unreadable.`,
        'Keep the media inside the project.',
      );
    }
    const digest = sha256(bytes);
    resources.push({ id: resource.id, sha256: digest });
    assets.push({
      id: resource.id,
      sourcePath: absolute,
      projectRoot,
      bundlePath: `media/${createHash('sha256').update(resource.id).digest('hex')}${extname(path).toLowerCase()}`,
      sha256: digest,
    });
  }
  resources.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    ok: true,
    value: {
      root: projectRoot,
      manifest,
      story,
      dataBytes,
      dataMap,
      assets,
      profiles,
      models,
      modelProfiles: Object.fromEntries(models.map((m) => [m.resource.id, m.profile])),
      hashes: { manifestSha256: sha256(manifestBytes), storySha256: sha256(storyBytes), resources },
      ...(credits.length && { credits, creditsSha256: sha256(encoder.encode(canonical(credits))) }),
    },
    diagnostics,
  };
}

export async function prepareLock(
  root: string,
  version: Version,
  proposed?: Uint8Array,
): Promise<Result<Lock>> {
  const schema = version === '0.3.0' ? LockV3Schema : LockV2Schema;
  const input = await readInputs(root, version, proposed);
  if (!input.ok) return input;
  const { root: projectRoot, manifest, hashes, profiles, modelProfiles } = input.value;
  let previous: Lock | undefined;
  try {
    const raw: unknown = JSON.parse(
      await readFile(await existingProjectFile(projectRoot, 'mapbard.lock.json'), 'utf8'),
    );
    if (raw && typeof raw === 'object' && 'lockVersion' in raw && raw.lockVersion !== version)
      return problem(
        'VERSION_UNSUPPORTED',
        'project',
        ['mapbard.lock.json', 'lockVersion'],
        'Lockfile version is unsupported.',
        'Use a compatible MapBard version or migrate explicitly.',
      );
    previous = schema.parse(raw);
  } catch {
    /* An absent or malformed lock is regenerated. */
  }
  const calculated =
    version === '0.3.0' ? calculateEvidence(normalize(input.value, 1, {})) : undefined;
  if (calculated && !calculated.ok) return calculated;
  const changed =
    !previous ||
    (previous.lockVersion === '0.3.0' &&
      (previous.creditsSha256 !== input.value.creditsSha256 ||
        canonical(previous.calculations) !== canonical(calculated?.value))) ||
    canonical(previous.inputs) !== canonical(hashes) ||
    canonical(previous.modelProfiles ?? {}) !== canonical(modelProfiles) ||
    canonical(previous.profiles) !== canonical(profiles);
  // Parsed so keys follow the schema, as the compile record writes them; otherwise `lock` and
  // `build` reorder each other's output.
  const lock: Lock = schema.parse({
    lockVersion: version,
    ...(input.value.creditsSha256 && { creditsSha256: input.value.creditsSha256 }),
    ...(calculated ? { calculations: calculated.value } : {}),
    projectId: manifest.id,
    revision: previous ? previous.revision + (changed ? 1 : 0) : 1,
    inputs: hashes,
    profiles,
    ...(Object.keys(modelProfiles).length ? { modelProfiles } : {}),
    ...(previous?.lastCompileInputs ? { lastCompileInputs: previous.lastCompileInputs } : {}),
  });
  return { ok: true, value: lock, diagnostics: input.diagnostics };
}

/** Prepare the lock for the exact UTF-8 manifest that add will stage beside it. */
export async function prepareResourceRegistration(
  root: string,
  manifest: string,
): Promise<Result<LockV2>> {
  return prepareLock(root, '0.2.0', encoder.encode(manifest)) as Promise<Result<LockV2>>;
}

async function writeLock(root: string, lock: Lock, expected?: Buffer): Promise<Result<Lock>> {
  const target = `${root}/mapbard.lock.json`;
  const stage = `${root}/.mapbard-lock-${randomUUID()}`;
  let created = false;
  try {
    const current = await lstat(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (current && !current.isFile())
      return problem(
        'ASSET_PATH_INVALID',
        'project',
        ['mapbard.lock.json'],
        'Lockfile is linked or not a file.',
        'Use a regular project lockfile.',
      );
    const file = await open(stage, 'wx');
    created = true;
    try {
      await file.writeFile(`${JSON.stringify(lock, null, 2)}\n`);
    } finally {
      await file.close();
    }
    if (expected && !(await readFile(target)).equals(expected)) {
      await rm(stage, { force: true });
      return problem(
        'INPUT_STALE',
        'project',
        ['mapbard.lock.json'],
        'Lockfile changed while recording compilation.',
        'Reload and compile the current project.',
      );
    }
    await rename(stage, target);
    return { ok: true, value: lock, diagnostics: [] };
  } catch (error) {
    if (created) await rm(stage, { force: true }).catch(() => undefined);
    return problem(
      'ASSET_COLLISION',
      'project',
      ['mapbard.lock.json'],
      `Could not replace lockfile: ${String(error)}`,
      'Check write access and retry.',
    );
  }
}

/** Refresh only CLI-owned derived state. Authored files are never rewritten. */
export async function refreshProjectLock(root: string): Promise<Result<LockV2>> {
  return refreshLock(root, '0.2.0') as Promise<Result<LockV2>>;
}
export async function refreshLock(root: string, version: Version): Promise<Result<Lock>> {
  const prepared = await prepareLock(root, version);
  if (!prepared.ok) return prepared;
  const written = await writeLock(root, prepared.value);
  return written.ok ? prepared : written;
}

/** Validate lock freshness before adapting 0.2 to the existing compiler core. */
export async function loadProjectV2(root: string): Promise<Result<LoadedProject>> {
  return loadLocked(root, '0.2.0');
}
export async function loadLocked(root: string, version: Version): Promise<Result<LoadedProject>> {
  const input = await readInputs(root, version);
  if (!input.ok) return input;
  const {
    root: projectRoot,
    manifest,
    story,
    hashes,
    profiles,
    models,
    modelProfiles,
  } = input.value;
  let rawLock: unknown;
  try {
    rawLock = JSON.parse(
      await readFile(await existingProjectFile(projectRoot, 'mapbard.lock.json'), 'utf8'),
    );
  } catch {
    return problem(
      'INPUT_STALE',
      'project',
      ['mapbard.lock.json'],
      'Project lockfile is missing or invalid.',
      'Run mapbard lock to refresh derived state.',
    );
  }
  if (
    rawLock &&
    typeof rawLock === 'object' &&
    'lockVersion' in rawLock &&
    rawLock.lockVersion !== version
  )
    return problem(
      'VERSION_UNSUPPORTED',
      'project',
      ['mapbard.lock.json', 'lockVersion'],
      'Lockfile version is unsupported.',
      'Use a compatible MapBard version or migrate explicitly.',
    );
  const parsed = (version === '0.3.0' ? LockV3Schema : LockV2Schema).safeParse(rawLock);
  if (!parsed.success)
    return parsed.error.issues.some((i) => i.path[0] === 'calculations')
      ? { ok: false, diagnostics: [stale()] }
      : shapeError('project', parsed.error.issues, version);
  const lock = parsed.data;
  const loaded = normalize(
    input.value,
    lock.revision,
    lock.lockVersion === '0.3.0' ? lock.calculations : {},
  );
  if (loaded.authoredEvidence) {
    const verified = verifyEvidence(loaded);
    if (!verified.ok) return verified;
  }
  const indexed = new Map(lock.inputs.resources.map((r) => [r.id, r.sha256]));
  for (const [index, model] of models.entries()) {
    const assetId = model.resource.id;
    if (
      indexed.get(assetId) !== model.sha256 ||
      !Object.hasOwn(lock.modelProfiles ?? {}, assetId) ||
      canonical(lock.modelProfiles?.[assetId]) !== canonical(model.profile)
    )
      return {
        ok: false,
        diagnostics: [
          failure(
            'INPUT_STALE',
            'project',
            ['resources', 'models', index],
            'The model digest or profile differs from the lockfile.',
            'Run mapbard lock after verifying the model.',
            { assetId },
          ),
        ],
      };
  }
  if (
    lock.projectId !== manifest.id ||
    (lock.lockVersion === '0.3.0' && lock.creditsSha256 !== input.value.creditsSha256) ||
    canonical(lock.inputs) !== canonical(hashes) ||
    canonical(lock.modelProfiles ?? {}) !== canonical(modelProfiles) ||
    canonical(lock.profiles) !== canonical(profiles)
  )
    return problem(
      'INPUT_STALE',
      'project',
      ['mapbard.lock.json'],
      'Lockfile hashes or profiles differ from current inputs.',
      'Run mapbard lock to refresh derived state.',
    );
  const sourceIds = new Set(manifest.resources.data.map((resource) => resource.id));
  const assetIds = new Set(manifest.resources.media.map((resource) => resource.id));
  const missing: Diagnostic[] = [];
  for (const [sceneIndex, scene] of story.scenes.entries()) {
    for (const [layerIndex, layer] of scene.layers.entries())
      if (!sourceIds.has(layer.sourceId))
        missing.push(
          failure(
            'REFERENCE_MISSING',
            'narrative',
            ['scenes', sceneIndex, 'layers', layerIndex, 'sourceId'],
            `Layer source ${layer.sourceId} is not registered.`,
            'Register the data resource or correct sourceId.',
            { sceneId: scene.id, layerId: layer.id, sourceId: layer.sourceId },
          ),
        );
    for (const [mediaIndex, media] of (scene.media ?? []).entries())
      if (!assetIds.has(media.assetId))
        missing.push(
          failure(
            'REFERENCE_MISSING',
            'narrative',
            ['scenes', sceneIndex, 'media', mediaIndex, 'assetId'],
            `Media ${media.assetId} is not registered.`,
            'Register the media resource or correct assetId.',
            { sceneId: scene.id, assetId: media.assetId },
          ),
        );
  }
  if (missing.length) return { ok: false, diagnostics: missing };
  const checked = validateProject(loaded);
  return checked.ok
    ? { ...checked, diagnostics: [...input.diagnostics, ...checked.diagnostics] }
    : checked;
}

function normalize(
  input: Inputs,
  revision: number,
  results: LockV3['calculations'],
): LoadedProject {
  const {
    root: projectRoot,
    manifest,
    story,
    hashes,
    dataBytes,
    dataMap,
    assets,
    profiles,
    models,
  } = input;

  const oldProject: LoadedProject['project'] = {
    projectVersion: '0.1.0',
    id: manifest.id,
    revision,
    artifacts: { narrative: 'story.json', design: 'story.json' },
    resources: {
      data: manifest.resources.data.map((r) => ({
        ...omitKeys(r, ['name']),
        sha256: hashes.resources.find((h) => h.id === r.id)!.sha256,
      })),
      media: manifest.resources.media.map((r) => ({
        ...omitKeys(r, ['name', 'mimeType', 'width', 'height', 'caption', 'credit', 'at']),
        location:
          r.location.type === 'local'
            ? { ...r.location, sha256: hashes.resources.find((h) => h.id === r.id)!.sha256 }
            : r.location,
      })),
    },
    ...(manifest.extensions ? { extensions: manifest.extensions } : {}),
  };
  const narrative: LoadedProject['narrative'] = {
    id: manifest.id,
    title: manifest.title,
    intent: manifest.intent,
    schemaVersion: '0.1.0',
    basemap: { style: 'neutral' },
    ...(manifest.theme ? { theme: manifest.theme } : {}),
    ...(manifest.layout ? { layout: manifest.layout } : {}),
    dataSources: manifest.resources.data.map((r) => ({
      id: r.id,
      name: r.name ?? r.id,
      kind: r.kind,
      path: r.path,
      profile: omitKeys(profiles[r.id]!, ['attributeStats']),
    })),
    mediaAssets: manifest.resources.media.map((r) => ({
      id: r.id,
      name: r.name ?? r.id,
      kind: r.kind,
      source: r.location.type,
      path: r.location.type === 'local' ? r.location.path : r.location.url,
      ...(r.mimeType ? { mimeType: r.mimeType } : {}),
      ...(r.width ? { width: r.width } : {}),
      ...(r.height ? { height: r.height } : {}),
      ...(r.caption ? { caption: r.caption } : {}),
      ...(r.credit ? { credit: r.credit } : {}),
      ...(r.at ? { location: r.at } : {}),
    })),
    scenes: story.scenes.map((scene) => ({
      ...omitKeys(scene as StoryV3['scenes'][number], [
        'annotations',
        'layers',
        'motion',
        'scenario',
      ]),
      content: scene.content ?? {},
      discourse: scene.discourse ?? {
        narrativeRole: 'develop',
        emphasis: 'medium',
        readerAgency: 'guided',
      },
      layers: scene.layers.map((layer) => ({
        ...omitKeys(layer, ['sourceId', 'filter', 'constant']),
        dataSourceId: layer.sourceId,
      })),
    })),
  };
  const design: LoadedProject['design'] = {
    designVersion: '0.1.0',
    sharedScales: story.sharedScales,
    scenes: story.scenes.map((scene) => ({
      sceneId: scene.id,
      annotations: scene.annotations,
      layers: scene.layers.map((layer) => ({
        layerId: layer.id,
        ...(layer.filter ? { filter: layer.filter } : {}),
        ...(layer.constant ? { constant: layer.constant } : {}),
      })),
    })),
  };
  const loaded: LoadedProject = {
    root: projectRoot,
    project: oldProject,
    narrative,
    design,
    dataMap,
    dataBytes,
    resolvedAssets: assets,
    ...(models.length ? { models } : {}),
    authoredFormat: manifest.formatVersion,
    ...(story.formatVersion === '0.3.0'
      ? {
          authoredEvidence: {
            ...(input.credits && { credits: input.credits }),
            calculations: story.calculations ?? [],
            results,
            scenarios: Object.fromEntries(
              story.scenes.flatMap((s) => (s.scenario ? [[s.id, s.scenario]] : [])),
            ),
          },
        }
      : {}),
    authoredBasemap: manifest.basemap,
    authoredMotion: {
      ...(manifest.motion ? { story: manifest.motion } : {}),
      ...(manifest.motionPresets ? { presets: manifest.motionPresets } : {}),
      scenes: Object.fromEntries(
        story.scenes.flatMap((scene) => (scene.motion ? [[scene.id, scene.motion]] : [])),
      ),
    },
    input: {
      projectId: manifest.id,
      revision,
      manifestSha256: hashes.manifestSha256,
      narrativeSha256: hashes.storySha256,
      designSha256: hashes.storySha256,
      resources: hashes.resources,
    },
  };
  return loaded;
}

/** Record successful compilation after a fresh load and compile. */
export async function recordProjectCompilation(
  root: string,
  compiled: Compiled,
): Promise<Result<LockV2>> {
  return recordCompilation(root, compiled, '0.2.0') as Promise<Result<LockV2>>;
}
export async function recordCompilation(
  root: string,
  compiled: Compiled,
  version: Version,
): Promise<Result<Lock>> {
  const loaded = await loadLocked(root, version);
  if (!loaded.ok) return loaded;
  if (
    !CompiledSchema.safeParse(compiled).success ||
    compiled.contractVersions.project !== version ||
    canonical(compiled.input) !== canonical(loaded.value.input)
  )
    return problem(
      'INPUT_STALE',
      'compiled',
      ['input'],
      'Compilation does not match current project inputs.',
      'Compile the freshly loaded project before recording its inputs.',
    );
  const projectRoot = loaded.value.root;
  let original: Buffer;
  let lock: Lock;
  try {
    original = await readFile(await existingProjectFile(projectRoot, 'mapbard.lock.json'));
    lock = (version === '0.3.0' ? LockV3Schema : LockV2Schema).parse(
      JSON.parse(original.toString('utf8')),
    );
  } catch {
    return problem(
      'INPUT_STALE',
      'project',
      ['mapbard.lock.json'],
      'Lockfile disappeared or changed during compilation.',
      'Refresh the lock and rebuild.',
    );
  }
  const { projectId, revision, manifestSha256, narrativeSha256, resources } = compiled.input;
  if (
    lock.projectId !== projectId ||
    (lock.lockVersion === '0.3.0' &&
      canonical(lock.calculations) !== canonical(loaded.value.authoredEvidence?.results)) ||
    lock.revision !== revision ||
    canonical(lock.inputs) !==
      canonical({ manifestSha256, storySha256: narrativeSha256, resources })
  ) {
    return problem(
      'INPUT_STALE',
      'project',
      ['mapbard.lock.json'],
      'Lock revision or inputs changed during compilation.',
      'Rebuild against the new revision.',
    );
  }
  const updated = { ...lock, lastCompileInputs: lock.inputs };
  return writeLock(projectRoot, updated, original);
}
