import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  ProjectV2Schema,
  StoryV2Schema,
  type ProjectV2,
  type Result,
  type StoryV2,
} from '@mapbard/schema';
import { loadProjectAny, refreshProjectLockV3 } from './format-v3.js';
import { refreshProjectLock } from './format-v2.js';
import { existingProjectFile } from './paths.js';
import { failure } from './types.js';

function omitKeys<T extends object, K extends keyof T>(value: T, keys: readonly K[]): Omit<T, K> {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key as K)),
  ) as Omit<T, K>;
}

export type MigrationReport = {
  from: '0.1.0' | '0.2.0';
  to: '0.2.0' | '0.3.0';
  source: string;
  destination: string;
  resources: number;
  scenes: number;
  files: string[];
};

/** Copy a checked project into the next format. The source is untouched. */
export async function migrateProject(
  source: string,
  destination: string,
  to?: MigrationReport['to'],
): Promise<Result<MigrationReport>> {
  const loaded = await loadProjectAny(source);
  if (!loaded.ok) return loaded;
  const { project, narrative, design } = loaded.value;
  const from = loaded.value.authoredFormat ?? '0.1.0';
  const version = from === '0.1.0' ? '0.2.0' : '0.3.0';
  if (from === '0.3.0' || (to !== undefined && version !== to))
    return {
      ok: false,
      diagnostics: [
        failure(
          'VERSION_UNSUPPORTED',
          'project',
          ['formatVersion'],
          'Unsupported migration from ' + from + '.',
          'Migrate one version at a time, from format 0.1 to 0.2 or 0.2 to 0.3.',
        ),
      ],
    };
  const target = resolve(destination);
  try {
    if ((await readdir(target)).length)
      return {
        ok: false,
        diagnostics: [
          failure(
            'ASSET_COLLISION',
            'project',
            [],
            'Migration destination is not empty.',
            'Choose a new or empty directory.',
          ),
        ],
      };
  } catch {
    /* New destination. */
  }
  if (from === '0.2.0') {
    const read = async (path: string) =>
      JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(
          await readFile(await existingProjectFile(loaded.value.root, path)),
        ),
      );
    const current = ProjectV2Schema.parse(await read('mapbard.json'));
    const story = StoryV2Schema.parse(await read('story.json'));
    return copyProject(current, story);
  }
  if (narrative.basemap.style !== 'neutral' || narrative.basemap.pmtilesUrl)
    return {
      ok: false,
      diagnostics: [
        failure(
          'CAPABILITY_UNSUPPORTED',
          'narrative',
          ['basemap'],
          'This 0.1 basemap cannot be migrated automatically.',
          'Select a supported provider explicitly after migrating the authored source.',
        ),
      ],
    };
  const unsupported = narrative.scenes.flatMap((scene) =>
    scene.layers.filter((layer) => layer.filter).map((layer) => `${scene.id}/${layer.id}`),
  );
  if (unsupported.length)
    return {
      ok: false,
      diagnostics: [
        failure(
          'CAPABILITY_UNSUPPORTED',
          'narrative',
          ['scenes'],
          `Legacy string filters need manual conversion: ${unsupported.join(', ')}.`,
          'Replace them with typed filters before migrating.',
        ),
      ],
    };
  const manifest: ProjectV2 = {
    formatVersion: '0.2.0',
    id: project.id,
    title: narrative.title,
    intent: narrative.intent,
    ...(narrative.theme ? { theme: narrative.theme } : {}),
    basemap: { provider: 'none' },
    resources: {
      data: project.resources.data.map((resource) => ({
        ...omitKeys(resource, ['sha256']),
        name: narrative.dataSources.find((item) => item.id === resource.id)?.name,
      })),
      media: project.resources.media.map(({ location, ...resource }) => {
        const asset = narrative.mediaAssets.find((item) => item.id === resource.id);
        return {
          ...resource,
          location:
            location.type === 'local' ? { type: 'local' as const, path: location.path } : location,
          name: asset?.name,
          mimeType: asset?.mimeType,
          width: asset?.width,
          height: asset?.height,
          caption: asset?.caption,
          credit: asset?.credit,
          at: asset?.location,
        };
      }),
    },
    ...(project.extensions ? { extensions: project.extensions } : {}),
  };
  const story: StoryV2 = {
    formatVersion: '0.2.0',
    scenes: narrative.scenes.map((scene) => {
      const designed = design.scenes.find((item) => item.sceneId === scene.id);
      return {
        id: scene.id,
        title: scene.title,
        narration: scene.narration,
        ...(scene.media ? { media: scene.media } : {}),
        ...(scene.mediaAnchors ? { mediaAnchors: scene.mediaAnchors } : {}),
        content: scene.content,
        discourse: scene.discourse,
        layers: scene.layers.map((layer) => {
          const extra = designed?.layers.find((item) => item.layerId === layer.id);
          return {
            ...omitKeys(layer, ['dataSourceId', 'filter']),
            sourceId: layer.dataSourceId,
            ...(extra?.filter ? { filter: extra.filter } : {}),
            ...(extra?.constant ? { constant: extra.constant } : {}),
          };
        }),
        camera: scene.camera,
        ...(scene.transitionIn ? { transitionIn: scene.transitionIn } : {}),
        annotations: designed?.annotations ?? [],
        ...(scene.controls ? { controls: scene.controls } : {}),
      };
    }),
    sharedScales: design.sharedScales,
    ...(design.extensions ? { extensions: design.extensions } : {}),
  };
  if (!ProjectV2Schema.safeParse(manifest).success || !StoryV2Schema.safeParse(story).success)
    return {
      ok: false,
      diagnostics: [
        failure(
          'VALUE_INVALID',
          'project',
          [],
          'Migration output did not satisfy format 0.2.',
          'Review the source project fields.',
        ),
      ],
    };
  return copyProject(manifest, story);

  async function copyProject(
    manifest: ProjectV2,
    story: StoryV2,
  ): Promise<Result<MigrationReport>> {
    const files = [
      ...(manifest.resources.models ?? []).map((r) => r.path),
      ...project.resources.data.map((r) => r.path),
      ...project.resources.media.flatMap((r) =>
        r.location.type === 'local' ? [r.location.path] : [],
      ),
    ];
    const reserved = new Set([
      'mapbard.json',
      'story.json',
      'mapbard.lock.json',
      'migration-report.json',
      '.gitattributes',
    ]);
    if (files.some((path) => reserved.has(path.toLowerCase())))
      return {
        ok: false,
        diagnostics: [
          failure(
            'ASSET_COLLISION',
            'project',
            ['resources'],
            'A resource path collides with a reserved project file.',
            'Rename the resource before migrating.',
          ),
        ],
      };
    await mkdir(target, { recursive: true });
    for (const path of files) {
      const dest = join(target, path);
      await mkdir(dirname(dest), { recursive: true });
      await cp(await existingProjectFile(source, path), dest);
    }
    await writeFile(
      join(target, 'mapbard.json'),
      `${JSON.stringify({ ...manifest, formatVersion: version }, null, 2)}\n`,
    );
    await writeFile(
      join(target, 'story.json'),
      `${JSON.stringify({ ...story, formatVersion: version }, null, 2)}\n`,
    );
    await writeFile(
      join(target, '.gitattributes'),
      '* text=auto\n*.json text eol=lf\n*.geojson text eol=lf\n*.csv text eol=lf\n',
    );
    const locked =
      version === '0.3.0' ? await refreshProjectLockV3(target) : await refreshProjectLock(target);
    if (!locked.ok) return locked;
    const report: MigrationReport = {
      from: version === '0.2.0' ? '0.1.0' : '0.2.0',
      to: version,
      source: resolve(source),
      destination: target,
      resources: files.length,
      scenes: story.scenes.length,
      files: [
        'mapbard.json',
        'story.json',
        'mapbard.lock.json',
        '.gitattributes',
        'migration-report.json',
        ...files,
      ],
    };
    await writeFile(join(target, 'migration-report.json'), `${JSON.stringify(report, null, 2)}\n`);
    return { ok: true, value: report, diagnostics: [] };
  }
}
