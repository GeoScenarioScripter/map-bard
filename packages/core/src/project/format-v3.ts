import { readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Compiled, LockV3, LoadedProject, Result } from '@mapbard/schema';
import { loadLocked, prepareLock, refreshLock, recordCompilation } from './format-v2.js';
import { loadProject } from './load.js';
import { existingProjectFile } from './paths.js';

export const loadProjectV3 = (root: string) => loadLocked(root, '0.3.0');

export const refreshProjectLockV3 = (root: string) =>
  refreshLock(root, '0.3.0') as Promise<Result<LockV3>>;

export const prepareResourceRegistrationV3 = (root: string, manifest: string) =>
  prepareLock(root, '0.3.0', new TextEncoder().encode(manifest)) as Promise<Result<LockV3>>;

export const recordProjectCompilationV3 = (root: string, compiled: Compiled) =>
  recordCompilation(root, compiled, '0.3.0') as Promise<Result<LockV3>>;

/** A modern manifest takes precedence, including when unreadable or unknown. */
export async function loadProjectAny(root: string): Promise<Result<LoadedProject>> {
  try {
    await lstat(join(root, 'mapbard.json'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return loadProject(root);
  }
  let version: unknown;
  try {
    version = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        await readFile(await existingProjectFile(root, 'mapbard.json')),
      ),
    ).formatVersion;
  } catch {
    /* The locked reader supplies the path and diagnostic. */
  }
  return loadLocked(root, version === '0.3.0' ? version : '0.2.0');
}
