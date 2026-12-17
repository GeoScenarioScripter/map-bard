import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ModelResourceSchema,
  type LoadedModel,
  type ModelResource,
  type Result,
  type Diagnostic,
} from '@mapbard/schema';
import { checkFileSize, checkModelResource } from '../assets/budgets.js';
import { readGlbProfile } from '../assets/glb.js';
import { sha256 } from './fingerprint.js';
import { existingProjectFile, projectRelativePath } from './paths.js';
import { failure } from './types.js';

/** Use the same error mapping for hand edits and CLI registrations, including invalid Zod fields. */
export function modelShapeError(issue: Diagnostic, raw: unknown): Diagnostic {
  const [resources, kind, index, key, field] = issue.path;
  if (resources !== 'resources' || kind !== 'models' || typeof index !== 'number') return issue;
  const row = (raw as { resources?: { models?: unknown[] } })?.resources?.models?.[index];
  if (!row || typeof row !== 'object') return issue;
  const ids = 'id' in row && typeof row.id === 'string' && row.id ? { assetId: row.id } : {};
  if (key === 'attribution' && (field === 'license' || field === undefined))
    return failure(
      'ASSET_LICENSE_MISSING',
      'project',
      ['resources', 'models', index, 'attribution', 'license'],
      'A model needs an SPDX licence.',
      'Supply a verified CC0-1.0 licence.',
      ids,
    );
  if (key === 'path')
    return failure(
      'ASSET_PATH_INVALID',
      'project',
      issue.path,
      'Expected a local GLB path.',
      'Use a project-relative .glb path without traversal.',
      ids,
    );
  return { ...issue, ids };
}

/** A profile, digest and raw bytes always describe the same read of one regular local file. */
export async function readLocalModel(
  root: string,
  resource: ModelResource,
  index: number,
): Promise<Result<LoadedModel>> {
  const ids = { assetId: resource.id };
  const path = ['resources', 'models', index, 'path'];
  const credit = checkModelResource(resource, index);
  if (credit.length) return { ok: false, diagnostics: credit };
  const invalid = () => ({
    ok: false as const,
    diagnostics: [
      failure(
        'ASSET_PATH_INVALID',
        'project',
        path,
        'Model path must be a regular project file without links.',
        'Copy the GLB into a real project directory and use a safe relative path.',
        ids,
      ),
    ],
  });
  if (!ModelResourceSchema.safeParse(resource).success) return invalid();
  let bytes: Uint8Array;
  try {
    let current = root;
    const parts = projectRelativePath(resource.path).split('/');
    for (const [i, part] of parts.entries()) {
      current = join(current, part);
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory()))
        return invalid();
      if (stat.isFile()) {
        const size = checkFileSize(stat.size, resource.id, index);
        if (size.some((d) => d.severity === 'error')) return { ok: false, diagnostics: size };
      }
    }
    bytes = await readFile(await existingProjectFile(root, resource.path));
  } catch (error) {
    if (error instanceof Error && error.name === 'ProjectPathError') return invalid();
    return {
      ok: false,
      diagnostics: [
        failure(
          'RESOURCE_MISSING',
          'project',
          path,
          'Model is missing or unreadable.',
          'Restore the model inside the project and refresh the lock.',
          ids,
        ),
      ],
    };
  }
  const profile = readGlbProfile(bytes, resource.id, index);
  if (!profile.ok) return profile;
  const diagnostics = checkModelResource(resource, index, profile.value);
  if (diagnostics.some((d) => d.severity === 'error')) return { ok: false, diagnostics };
  return {
    ok: true,
    value: { resource, bytes, profile: profile.value, sha256: sha256(bytes) },
    diagnostics,
  };
}
