import { cp, lstat, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual, promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileProject,
  critiqueProject,
  explainClaim,
  ingestDataFile,
  loadProjectV2,
  loadProjectV3,
  readLocalModel,
  parseProjectManifestV2,
  parseProjectManifestV3,
  migrateProject,
  refreshProjectLock as refreshProjectLockV2,
  refreshProjectLockV3,
  recordProjectCompilation,
  recordProjectCompilationV3,
  registerMedia,
  slugify,
} from '@mapbard/core';
import {
  STAGE1_CAPABILITIES,
  budgetDiagnostics,
  sizeReport,
  type SizeReport,
} from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import {
  type CheckMode,
  type Diagnostic,
  type ProjectV2,
  type ProjectV3,
  type StoryV2,
  type StoryV3,
  type ModelResource,
} from '@mapbard/schema';
import { Registration } from './registration.js';

export const issue = (
  code: Diagnostic['code'],
  artifact: Diagnostic['artifact'],
  path: Diagnostic['path'],
  message: string,
  remedy: string,
  severity: Diagnostic['severity'] = 'error',
): Diagnostic => ({ code, artifact, path, message, remedy, severity, ids: {} });
export type Outcome = { result?: unknown; diagnostics: Diagnostic[] };
/** Names that become IDs and project paths stay printable ASCII to avoid encoding surprises. */
const asciiName = (name: string): boolean => /^[\x20-\x7e]+$/.test(name);
const jsonFile = async <T>(path: string): Promise<T> =>
  JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path))) as T;
const saveJson = async (path: string, value: unknown): Promise<void> => {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
};

export type Format = ProjectV2['formatVersion'] | ProjectV3['formatVersion'];

/** Read only regular files for dispatch. The selected core reader diagnoses invalid inputs. */
export async function projectFile<T>(root: string, file: 'mapbard.json' | 'story.json') {
  const path = join(root, file);
  try {
    if ((await lstat(path)).isFile()) return await jsonFile<T>(path);
  } catch {
    // Core reports missing, malformed and unreadable project files.
  }
  return undefined;
}

export async function projectFormat(root: string): Promise<Format> {
  const manifest = await projectFile<{ formatVersion?: unknown }>(root, 'mapbard.json');
  return manifest?.formatVersion === '0.3.0' ? '0.3.0' : '0.2.0';
}

async function loadLocked(root: string) {
  return (await projectFormat(root)) === '0.3.0' ? loadProjectV3(root) : loadProjectV2(root);
}

export async function refreshProjectLock(root: string) {
  return (await projectFormat(root)) === '0.3.0'
    ? refreshProjectLockV3(root)
    : refreshProjectLockV2(root);
}

export async function explain(root: string, id: string): Promise<Outcome> {
  const loaded = await loadLocked(root);
  if (!loaded.ok) return { diagnostics: loaded.diagnostics };
  const claim = explainClaim(loaded.value, id);
  return {
    result: claim.ok ? claim.value : undefined,
    diagnostics: [...loaded.diagnostics, ...claim.diagnostics],
  };
}

export async function initialize(
  directory: string,
  template: boolean,
  formatVersion: Format = '0.2.0',
): Promise<Outcome> {
  const root = resolve(directory);
  if (!asciiName(basename(root)))
    return {
      diagnostics: [
        issue(
          'VALUE_INVALID',
          'project',
          [basename(root)],
          'Project directory names must use English (ASCII) characters.',
          'Choose a directory name such as my-story.',
        ),
      ],
    };
  try {
    if ((await readdir(root)).length)
      return {
        diagnostics: [
          issue(
            'ASSET_COLLISION',
            'project',
            [],
            'Destination is not empty.',
            'Choose an empty directory.',
          ),
        ],
      };
  } catch {
    /* New directory. */
  }
  await mkdir(root, { recursive: true });
  const id = slugify(basename(root));
  const manifest: ProjectV2 | ProjectV3 = {
    formatVersion,
    id,
    title: template ? 'My first map story' : id,
    intent: 'Describe the geographic story.',
    basemap: { provider: 'openfreemap', style: 'positron', fallback: ['versatiles'] },
    resources: { data: [], media: [] },
  };
  const story: StoryV2 | StoryV3 = {
    formatVersion,
    scenes: [
      {
        id: 'introduction',
        title: 'Introduction',
        narration: 'Write your story here.',
        layers: [],
        camera: { center: [0, 0], zoom: 2 },
        annotations: [],
      },
    ],
    sharedScales: [],
  };
  await saveJson(join(root, 'mapbard.json'), manifest);
  await saveJson(join(root, 'story.json'), story);
  await writeFile(join(root, '.gitignore'), 'out/\n.mapbard-preview/\n.mapbard-visual/\n');
  await writeFile(
    join(root, '.gitattributes'),
    '*.json text eol=lf\n*.geojson text eol=lf\n*.csv text eol=lf\n',
  );
  const locked = await refreshProjectLock(root);
  if (template) await installSkill(root);
  return {
    result: {
      directory: root,
      files: [
        'mapbard.json',
        'story.json',
        'mapbard.lock.json',
        '.gitignore',
        '.gitattributes',
        ...(template ? ['skills/mapbard/SKILL.md'] : []),
      ],
    },
    diagnostics: locked.diagnostics,
  };
}

/** Install the versioned pack bundled with this CLI build. */
export async function installSkill(
  root: string,
  target: 'project' | 'claude' | 'codex' = 'project',
): Promise<Outcome> {
  const source = fileURLToPath(new URL('./skill/', import.meta.url));
  const destination = join(root, target === 'claude' ? '.claude/skills/mapbard' : 'skills/mapbard');
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });
  if (target === 'codex') {
    const agents = join(root, 'AGENTS.md');
    const marker = 'Read `skills/mapbard/SKILL.md` before authoring MapBard stories.';
    const previous = await readFile(agents, 'utf8').catch(() => '');
    if (!previous.includes(marker))
      await writeFile(
        agents,
        `${previous}${previous.endsWith('\n') || !previous ? '' : '\n'}${marker}\n`,
      );
  }
  const version = /^version:\s*(\S+)/m.exec(await readFile(join(source, 'SKILL.md'), 'utf8'))?.[1];
  return { result: { directory: destination, version }, diagnostics: [] };
}

const uniqueKeys = (values: unknown[]): boolean =>
  values.every((value) => typeof value === 'string' || typeof value === 'number') &&
  new Set(values).size === values.length;

export async function add(
  root: string,
  files: string[],
  requestedId?: string,
  attribution?: string,
  featureProperty?: string,
  license?: string,
  url?: string,
): Promise<Outcome> {
  const manifestPath = join(root, 'mapbard.json');
  let original: Buffer;
  let manifest: ProjectV2 | ProjectV3;
  try {
    original = await readFile(manifestPath);
    const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(original)) as {
      formatVersion?: unknown;
    };
    const parsed =
      raw?.formatVersion === '0.3.0' ? parseProjectManifestV3(raw) : parseProjectManifestV2(raw);
    if (!parsed.ok) return { diagnostics: parsed.diagnostics };
    manifest = parsed.value;
  } catch {
    return {
      diagnostics: [
        issue(
          'RESOURCE_MISSING',
          'project',
          ['mapbard.json'],
          `No readable mapbard.json in ${root}.`,
          'Run mapbard init <dir>, or put --project <dir> before the command.',
        ),
      ],
    };
  }
  if (requestedId !== undefined && !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(requestedId))
    return {
      diagnostics: [
        issue(
          'VALUE_INVALID',
          'project',
          ['--id'],
          `Resource ID ${requestedId} is not allowed.`,
          'Use English letters, digits, hyphens or underscores, for example river-gauges.',
        ),
      ],
    };
  if (requestedId && files.length > 1)
    return {
      diagnostics: [
        issue(
          'VALUE_INVALID',
          'project',
          ['--id'],
          '--id names a single resource but several files were given.',
          'Add the files one at a time, each with its own --id.',
        ),
      ],
    };
  const registration = new Registration(root);
  const added: string[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const file of files) {
    const source = resolve(file);
    const extension = extname(source).toLowerCase();
    const model = extension === '.glb';
    const media = !model && !['.geojson', '.json', '.csv'].includes(extension);
    const id = requestedId ?? slugify(basename(source));
    if (!asciiName(basename(source))) {
      diagnostics.push(
        issue(
          'VALUE_INVALID',
          media ? 'media' : 'data',
          [file],
          `File name ${basename(source)} must use English (ASCII) characters.`,
          'Rename the file, for example to river-gauges.geojson, and add it again.',
        ),
      );
      continue;
    }
    if (
      manifest.resources.data.some((entry) => entry.id === id) ||
      manifest.resources.media.some((entry) => entry.id === id) ||
      manifest.resources.models?.some((entry) => entry.id === id)
    ) {
      diagnostics.push({
        ...issue(
          'ID_DUPLICATE',
          'project',
          ['resources', id],
          `Resource ${id} already exists.`,
          'Use --id with a unique ID.',
        ),
        ids: model ? { assetId: id } : {},
      });
      continue;
    }
    const target = join(root, model ? 'assets' : media ? 'media' : 'data', basename(source));
    const path = relative(root, target).replaceAll('\\', '/');
    try {
      let resource: ModelResource | undefined;
      if (model) {
        const index = manifest.resources.models?.length ?? 0;
        if (featureProperty !== undefined) {
          diagnostics.push({
            ...issue(
              'VALUE_INVALID',
              'project',
              ['--feature-id'],
              'A GLB cannot have a feature ID property.',
              'Add the GLB without --feature-id.',
            ),
            ids: { assetId: id },
          });
          continue;
        }
        resource = {
          id,
          kind: 'glb',
          path,
          attribution: { label: attribution ?? '', license: license ?? '', url: url ?? '' },
        };
        const candidate = await readLocalModel(
          resolve(source, '..'),
          { ...resource, path: basename(source) },
          index,
        );
        if (!candidate.ok) {
          diagnostics.push(...candidate.diagnostics);
          continue;
        }
        const priorPaths = [
          ...manifest.resources.data.map((r) => r.path),
          ...manifest.resources.media.flatMap((r) =>
            r.location.type === 'local' ? [r.location.path] : [],
          ),
          ...(manifest.resources.models ?? []).map((r) => r.path),
        ];
        if (priorPaths.some((p) => p.toLowerCase() === path.toLowerCase())) {
          diagnostics.push({
            ...issue(
              'ASSET_COLLISION',
              'project',
              ['resources', 'models', index, 'path'],
              'Resource path is already registered.',
              'Use a distinct file name.',
            ),
            ids: { assetId: id },
          });
          continue;
        }
      }
      const placement = await registration.place(source, target, id);
      if (placement) {
        diagnostics.push(placement);
        continue;
      }
      const credit = attribution ?? 'Attribution pending';
      if (resource) {
        (manifest.resources.models ??= []).push(resource);
      } else if (media) {
        const info = await registerMedia({ path: target, id });
        manifest.resources.media.push({
          id,
          kind: info.kind,
          location: { type: 'local', path },
          attribution: { label: credit },
          name: info.name,
          mimeType: info.mimeType,
          ...(info.width ? { width: info.width } : {}),
          ...(info.height ? { height: info.height } : {}),
        });
      } else {
        const info = await ingestDataFile(target, { id, path });
        const features = info.data.features;
        const propertyKeys = (name: string): unknown[] =>
          features.map((feature) => feature.properties?.[name]);
        const byProperty = (property: string) =>
          ({ method: 'property', property, scope: 'source' }) as const;
        const featureId = featureProperty
          ? uniqueKeys(propertyKeys(featureProperty))
            ? byProperty(featureProperty)
            : undefined
          : uniqueKeys(features.map((feature) => (feature as { id?: unknown }).id))
            ? ({ method: 'geojson-id', scope: 'source' } as const)
            : uniqueKeys(propertyKeys('id'))
              ? byProperty('id')
              : undefined;
        if (!featureId) {
          const candidates = info.dataSource.profile.attributes
            .map((attr) => attr.name)
            .filter((name) => uniqueKeys(propertyKeys(name)));
          diagnostics.push(
            issue(
              'VALUE_INVALID',
              'data',
              ['resources', id, 'featureId'],
              featureProperty
                ? `Property ${featureProperty} is missing or repeated in ${id}.`
                : `No unique feature ID was found in ${id}.`,
              candidates.length
                ? `Pass --feature-id with a unique property: ${candidates.join(', ')}.`
                : 'Add unique GeoJSON feature IDs or a unique property, then pass --feature-id.',
            ),
          );
          await registration.discard(target, diagnostics);
          continue;
        }
        manifest.resources.data.push({
          id,
          kind: extension === '.csv' ? 'csv' : 'geojson',
          path,
          crs: 'EPSG:4326',
          featureId,
          attributes: info.dataSource.profile.attributes.map((attr) => ({
            name: attr.name,
            observedType: attr.dataType,
            inferredLevel: attr.measurement,
            role:
              attr.name === 'id'
                ? 'identifier'
                : attr.dataType === 'number'
                  ? 'quantity'
                  : 'category',
            level: attr.measurement,
            unit: null,
          })),
          attribution: { label: credit },
          name: info.dataSource.name,
        });
      }
      added.push(id);
      if (!attribution)
        diagnostics.push(
          issue(
            'VALUE_INVALID',
            media ? 'media' : 'data',
            ['resources', id, 'attribution'],
            `Attribution is missing for ${id}.`,
            'Add a real attribution label before publishing.',
            'warning',
          ),
        );
    } catch (error) {
      await registration.discard(target, diagnostics);
      diagnostics.push(
        issue(
          'VALUE_INVALID',
          media ? 'media' : 'data',
          [file],
          String(error),
          'Use a supported readable local file.',
        ),
      );
    }
  }
  await registration.commit(manifest, original, added, diagnostics);
  return { result: { added }, diagnostics };
}

export async function inspect(root: string, resourceId?: string): Promise<Outcome> {
  const loaded = await loadLocked(root);
  if (!loaded.ok) return { diagnostics: loaded.diagnostics };
  const manifest = await jsonFile<ProjectV2 | ProjectV3>(join(root, 'mapbard.json'));
  const lock = await jsonFile<{ profiles: Record<string, unknown> }>(
    join(root, 'mapbard.lock.json'),
  );
  const ids = resourceId ? [resourceId] : manifest.resources.data.map((entry) => entry.id);
  const result = (
    await Promise.all(
      ids.map(async (id) => {
        const source = manifest.resources.data.find((entry) => entry.id === id);
        const profile = lock.profiles[id];
        if (!source || !profile) return undefined;
        const data = (await ingestDataFile(join(root, source.path), { id })).data.features;
        const featureIds = data.map((feature) =>
          source.featureId.method === 'geojson-id'
            ? (feature as { id?: unknown }).id
            : feature.properties?.[source.featureId.property],
        );
        const distributions = Object.fromEntries(
          source.attributes.map((attribute) => {
            const values = data
              .map((feature) => feature.properties?.[attribute.name])
              .filter((value) => value !== null && value !== undefined && value !== '');
            const numeric = values.filter(
              (value): value is number => typeof value === 'number' && Number.isFinite(value),
            );
            if (attribute.observedType === 'number' && numeric.length) {
              let min = Infinity;
              let max = -Infinity;
              for (const value of numeric) {
                min = Math.min(min, value);
                max = Math.max(max, value);
              }
              const bins = [0, 0, 0, 0, 0];
              for (const value of numeric)
                bins[Math.min(4, Math.floor(((value - min) / (max - min || 1)) * 5))]!++;
              return [attribute.name, { min, max, bins }];
            }
            const counts = new Map<string, number>();
            for (const value of values)
              counts.set(String(value), (counts.get(String(value)) ?? 0) + 1);
            return [
              attribute.name,
              {
                topValues: [...counts]
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 10)
                  .map(([value, count]) => ({ value, count })),
              },
            ];
          }),
        );
        const geometry = (profile as { geometryType?: string }).geometryType;
        return {
          id,
          path: source.path,
          profile,
          featureId: source.featureId,
          featureIdUnique:
            featureIds.every((value) => value !== null && value !== undefined) &&
            new Set(featureIds).size === featureIds.length,
          distributions,
          suggestedTechniques:
            geometry === 'point'
              ? ['point', 'graduated-symbol']
              : geometry === 'line'
                ? ['line']
                : geometry === 'polygon'
                  ? ['fill', 'choropleth']
                  : [],
        };
      }),
    )
  ).filter(Boolean);
  if (resourceId && !result.length)
    return {
      diagnostics: [
        issue(
          'REFERENCE_MISSING',
          'data',
          [resourceId],
          'Resource is not registered.',
          'Run mapbard add first.',
        ),
      ],
    };
  return { result, diagnostics: loaded.diagnostics };
}

export async function prepare(
  root: string,
  offline: boolean,
  refresh: boolean,
  mode: CheckMode = 'full',
) {
  // Reject before loading, since the locked reader recomputes every declaration.
  if (mode === 'schema-only') {
    const story = await projectFile<StoryV3>(root, 'story.json');
    const declarations = story?.calculations?.length;
    if (declarations || (story && /\{\{bind\b/u.test(JSON.stringify(story)))) {
      return {
        diagnostics: [
          issue(
            'CAPABILITY_UNSUPPORTED',
            'narrative',
            declarations ? ['calculations'] : [],
            'Calculations and binding tokens are disabled in schema-only mode.',
            'Remove calculations and bindings or use an evidence-enabled mode.',
          ),
        ],
      };
    }
  }
  if (refresh) {
    const lock = await refreshProjectLock(root);
    if (!lock.ok) return { diagnostics: lock.diagnostics };
  }
  const loaded = await loadLocked(root);
  if (!loaded.ok) return { diagnostics: loaded.diagnostics };
  const manifest = loaded.value.project;
  const attribution: Diagnostic[] = [...manifest.resources.data, ...manifest.resources.media]
    .filter((resource) => resource.attribution.label === 'Attribution pending')
    .map((resource) =>
      issue(
        'VALUE_INVALID',
        'project',
        ['resources', resource.id, 'attribution'],
        `Attribution is missing for ${resource.id}.`,
        'Replace the placeholder with the source credit.',
      ),
    );
  // Placeholder credits block publishing, but compile anyway so every problem is reported at once.
  const compiled = compileProject(loaded.value, STAGE1_CAPABILITIES, {
    offline,
    ...(mode === 'schema-only' && { mode }),
  });
  // Revalidation may find the same per-model budget warning during load and compilation.
  const diagnostics = [
    ...loaded.diagnostics,
    ...compiled.diagnostics.filter(
      (d) =>
        !loaded.diagnostics.some(
          (prev) =>
            prev.code === d.code &&
            prev.ids.assetId === d.ids.assetId &&
            prev.message === d.message,
        ),
    ),
  ];
  if (!compiled.ok) return { loaded: loaded.value, diagnostics: [...attribution, ...diagnostics] };
  const critic =
    mode === 'static' || mode === 'full' ? critiqueProject(loaded.value, compiled.value) : [];
  return {
    loaded: loaded.value,
    compiled: compiled.value,
    diagnostics: [...attribution, ...diagnostics, ...critic],
  };
}

const gzipped = promisify(gzip);
/** Text that servers gzip; fonts, images and video are already compressed and count as is. */
const COMPRESSIBLE = new Set(['.js', '.css', '.html', '.json', '.geojson', '.svg', '.txt']);

/** Raw and gzip sizes of a built publication's files, against the size budgets. */
export async function measurePublication(
  directory: string,
  files: readonly string[],
): Promise<SizeReport> {
  return sizeReport(
    await Promise.all(
      files.map(async (path) => {
        const bytes = await readFile(join(directory, path));
        return {
          path,
          bytes: bytes.length,
          gzipBytes: COMPRESSIBLE.has(extname(path).toLowerCase())
            ? (await gzipped(bytes, { level: 9 })).length
            : bytes.length,
        };
      }),
    ),
  );
}

/** Each budgeted JavaScript part on its own, then the totals by kind and the budgets. */
export const sizeSummary = (sizes: SizeReport) => ({
  parts: sizes.files.filter((file) => file.kind === 'core' || file.kind === 'tier'),
  totals: sizes.totals,
  budgets: sizes.budgets,
});

/**
 * Build a publication into `output`. `refresh` updates the lockfile first and `record` notes the
 * compiled inputs in it afterwards; `check --visual` turns both off, so it never edits the project.
 */
export async function build(
  root: string,
  output: string,
  offline: boolean,
  { refresh = true, record = true }: { refresh?: boolean; record?: boolean } = {},
): Promise<Outcome> {
  const prepared = await prepare(root, offline, refresh);
  if (
    !prepared.compiled ||
    !prepared.loaded ||
    prepared.diagnostics.some((d) => d.severity === 'error')
  )
    return { diagnostics: prepared.diagnostics };
  const modelBytes: { id: string; bytes: Uint8Array }[] = [];
  for (const { id, sha256 } of prepared.compiled.models ?? []) {
    const matches = prepared.loaded.models?.filter((m) => m.resource.id === id) ?? [];
    const match = matches[0];
    if (
      matches.length !== 1 ||
      !match ||
      match.sha256 !== sha256 ||
      modelBytes.some((m) => m.id === id)
    ) {
      return {
        diagnostics: [
          {
            ...issue(
              'INPUT_STALE',
              'project',
              ['resources', 'models'],
              'Compiled model inputs differ from the registered files.',
              'Reload the project and rebuild.',
            ),
            ids: { assetId: id },
          },
        ],
      };
    }
    modelBytes.push({ id, bytes: match.bytes });
  }
  const publication = renderCompiled(prepared.compiled, {
    ...(modelBytes.length ? { modelBytes } : {}),
    currentInput: prepared.loaded.input,
    dataBytes: prepared.loaded.dataBytes,
    assets: prepared.loaded.resolvedAssets,
  });
  if (!publication.ok) return { diagnostics: publication.diagnostics };
  const out = resolve(root, output);
  const relativeOut = relative(resolve(root), out);
  if (
    !relativeOut ||
    relativeOut === '..' ||
    relativeOut.startsWith(`..\\`) ||
    relativeOut.startsWith('../') ||
    isAbsolute(relativeOut)
  )
    return {
      diagnostics: [
        issue(
          'ASSET_PATH_INVALID',
          'export',
          [out],
          'Output must be inside the project.',
          'Choose a project-relative output directory.',
        ),
      ],
    };
  let parent = resolve(root);
  for (const segment of relativeOut.split(/[\\/]/).slice(0, -1)) {
    parent = join(parent, segment);
    const entry = await lstat(parent).catch(() => undefined);
    if (entry && (!entry.isDirectory() || entry.isSymbolicLink()))
      return {
        diagnostics: [
          issue(
            'ASSET_PATH_INVALID',
            'export',
            [parent],
            'Output parent is linked or is not a directory.',
            'Choose a regular project directory.',
          ),
        ],
      };
  }
  const existingOutput = await lstat(out).catch(() => undefined);
  if (existingOutput && (!existingOutput.isDirectory() || existingOutput.isSymbolicLink()))
    return {
      diagnostics: [
        issue(
          'ASSET_PATH_INVALID',
          'export',
          [out],
          'Output is linked or is not a directory.',
          'Choose a regular project directory.',
        ),
      ],
    };
  const staging = `${out}.next-${randomUUID()}`;
  const written = await writeCompiledBundle(publication.value, staging);
  if (!written.ok) return { diagnostics: written.diagnostics };
  const verification = {
    input: prepared.compiled.input,
    offline,
    requiredNetwork: prepared.compiled.requiredNetwork,
    requiredHosts: [
      ...new Set(prepared.compiled.requiredNetwork.map((url) => new URL(url).host)),
    ].sort(),
    compilerVersion: prepared.compiled.compilerVersion,
  };
  const backup = `${out}.previous-${randomUUID()}`;
  let backedUp = false;
  let installed = false;
  let sizes: SizeReport;
  let failure: Diagnostic[] | undefined;
  try {
    await saveJson(join(staging, 'verification.json'), verification);
    sizes = await measurePublication(staging, written.value.written);
    // An unused registration still participates in the input snapshot. Verify the
    // whole project again after staging, even for a read-only visual check.
    if (prepared.loaded.models?.length) {
      const current = await loadLocked(root);
      if (!current.ok) failure = current.diagnostics;
      else if (!isDeepStrictEqual(current.value.input, prepared.compiled.input)) {
        const changed = prepared.loaded.models.find(
          (model) =>
            !current.value.models?.some(
              (m) => m.resource.id === model.resource.id && m.sha256 === model.sha256,
            ),
        );
        failure = [
          {
            ...issue(
              'INPUT_STALE',
              'project',
              ['mapbard.lock.json'],
              'The project changed during publication.',
              'Review the edits and rebuild.',
            ),
            ids: changed ? { assetId: changed.resource.id } : {},
          },
        ];
      }
      if (failure) throw Error('Project changed during staging');
    }
    const renameWithRetry = async (from: string, to: string): Promise<void> => {
      for (let attempt = 0; ; attempt++) {
        try {
          await rename(from, to);
          return;
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (attempt >= 4 || (code !== 'EPERM' && code !== 'EBUSY')) throw error;
          await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
        }
      }
    };

    if (existingOutput) {
      await stat(join(out, 'verification.json'));
      await renameWithRetry(out, backup);
      backedUp = true;
    }
    await renameWithRetry(staging, out);
    installed = true;
    if (record) {
      const recordCompilation =
        prepared.loaded.authoredFormat === '0.3.0'
          ? recordProjectCompilationV3
          : recordProjectCompilation;
      const recorded = await recordCompilation(root, prepared.compiled);
      if (!recorded.ok) {
        failure = recorded.diagnostics;
        throw Error('Could not record compilation');
      }
    }
  } catch (error) {
    const diagnostics = failure ?? [
      issue(
        'ASSET_COLLISION',
        'export',
        [out],
        String(error),
        'Check write access and choose a generated output directory.',
      ),
    ];
    try {
      // Undo only our new publication. Never delete a backup on a failed restore.
      if (installed) await rename(out, staging);
      if (backedUp) await rename(backup, out);
      await rm(staging, { recursive: true, force: true });
    } catch (rollback) {
      diagnostics.push(
        issue(
          'ASSET_COLLISION',
          'export',
          [out],
          `Could not complete rollback: ${String(rollback)}`,
          `Check ${out} and ${staging}. ${backedUp ? 'Recover prior output from ' + backup + ' if necessary.' : 'Remove the failed generated output.'}`,
        ),
      );
    }
    return { diagnostics };
  }
  const cleanupDiagnostics: Diagnostic[] = [];
  if (backedUp) {
    try {
      await rm(backup, { recursive: true, force: true });
    } catch {
      cleanupDiagnostics.push(
        issue(
          'ASSET_COLLISION',
          'export',
          [backup],
          'Previous generated output could not be removed.',
          'Remove the previous generated directory when it is no longer needed.',
          'warning',
        ),
      );
    }
  }
  return {
    result: {
      directory: out,
      verification,
      files: [...written.value.written, 'verification.json'],
      sizes: sizeSummary(sizes),
    },
    diagnostics: [
      ...prepared.diagnostics,
      ...publication.diagnostics,
      ...cleanupDiagnostics,
      ...budgetDiagnostics(sizes),
    ],
  };
}

export { migrateProject };
