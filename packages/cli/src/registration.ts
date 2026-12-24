import { constants } from 'node:fs';
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { prepareResourceRegistration, prepareResourceRegistrationV3 } from '@mapbard/core';
import type { Diagnostic, ProjectV2, ProjectV3 } from '@mapbard/schema';

function collision(path: string, message: string, remedy: string, assetId?: string): Diagnostic {
  return {
    code: 'ASSET_COLLISION',
    severity: 'error',
    artifact: 'project',
    path: [path],
    ids: assetId ? { assetId } : {},
    message,
    remedy,
  };
}
async function inspect(path: string) {
  return lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
}

/** Own only files created by this invocation. Existing files registered in place are never removed. */
export class Registration {
  private readonly copies = new Set<string>();
  private readonly directories = new Set<string>();
  private readonly root: string;
  constructor(root: string) {
    this.root = root;
  }

  async place(source: string, target: string, assetId: string): Promise<Diagnostic | undefined> {
    const directory = dirname(target);
    const folder = await inspect(directory);
    const invalid = (): Diagnostic => ({
      ...collision(
        relative(this.root, target),
        'Linked, reserved or non-regular resource path.',
        'Use a regular file and a real project resource directory.',
        assetId,
      ),
      code: 'ASSET_PATH_INVALID',
    });
    if (folder && !folder.isDirectory()) return invalid();
    if (!folder) {
      const sibling = (await readdir(this.root)).some(
        (n) => n.toLowerCase() === basename(directory).toLowerCase(),
      );
      if (sibling) return invalid();
      await mkdir(directory);
      this.directories.add(directory);
    }
    if (relative(source, target) === '') {
      if (!(await lstat(target)).isFile()) return invalid();
      return;
    }
    const conflict = () =>
      collision(
        relative(this.root, target),
        'Resource destination already exists.',
        'Choose a different file name or register the existing file in place.',
        assetId,
      );
    if ((await readdir(directory)).some((n) => n.toLowerCase() === basename(target).toLowerCase()))
      return conflict();
    try {
      await copyFile(source, target, constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return conflict();
      throw error;
    }
    this.copies.add(target);
  }

  async discard(target: string, diagnostics: Diagnostic[]) {
    if (!this.copies.has(target)) return;
    try {
      await rm(target, { force: true });
      this.copies.delete(target);
    } catch (error) {
      diagnostics.push(
        collision(target, String(error), 'Remove this unregistered copy before retrying.'),
      );
    }
  }

  /** Validate one final manifest and its derived lock before making either visible. */
  async commit(
    manifest: ProjectV2 | ProjectV3,
    original: Buffer,
    added: string[],
    diagnostics: Diagnostic[],
  ) {
    let staging: string | undefined;
    let replaced = false;
    let retain = false;
    try {
      if (!added.length) return;
      const text = `${JSON.stringify(manifest, null, 2)}\n`;
      const manifestPath = join(this.root, 'mapbard.json');
      const lockPath = join(this.root, 'mapbard.lock.json');
      const lock = await inspect(lockPath);
      if ((lock && !lock.isFile()) || !(await lstat(manifestPath)).isFile())
        throw Error('Expected regular manifest and lock files');
      const prior = lock ? await readFile(lockPath) : undefined;
      const prepare =
        manifest.formatVersion === '0.3.0'
          ? prepareResourceRegistrationV3
          : prepareResourceRegistration;
      const prepared = await prepare(this.root, text);
      diagnostics.push(...prepared.diagnostics);
      if (!prepared.ok) {
        added.length = 0;
        return;
      }
      staging = await mkdtemp(join(this.root, '.mapbard-add-'));
      const nextManifest = join(staging, 'mapbard.json');
      const nextLock = join(staging, 'mapbard.lock.json');
      await writeFile(join(staging, 'original.json'), original, { flag: 'wx' });
      await writeFile(nextManifest, text, { flag: 'wx' });
      await writeFile(nextLock, `${JSON.stringify(prepared.value, null, 2)}\n`, { flag: 'wx' });
      if (!(await readFile(manifestPath)).equals(original))
        throw Error('Manifest changed during registration');
      await rename(nextManifest, manifestPath);
      replaced = true;
      // Last operation. A failed atomic rename leaves the original lock (or absence) intact.
      if (prior ? !(await readFile(lockPath)).equals(prior) : await inspect(lockPath))
        throw Error('Lock changed during registration');
      await rename(nextLock, lockPath);
    } catch (error) {
      added.length = 0;
      diagnostics.push(
        collision(
          'mapbard.json',
          `Could not commit project resources: ${String(error)}`,
          'Check the manifest and lockfile and retry.',
        ),
      );
      if (replaced && staging) {
        try {
          await rename(join(staging, 'original.json'), join(this.root, 'mapbard.json'));
        } catch (rollback) {
          retain = true;
          diagnostics.push(
            collision(
              'mapbard.json',
              String(rollback),
              `Recover mapbard.json from ${staging}/original.json. New copies were retained.`,
            ),
          );
        }
      }
    } finally {
      if (!retain) {
        if (staging)
          await rm(staging, { recursive: true, force: true }).catch((error) =>
            diagnostics.push({
              ...collision(staging!, String(error), 'Remove the staging directory.'),
              severity: 'warning',
            }),
          );
        if (!added.length) for (const file of this.copies) await this.discard(file, diagnostics);
        // Empty directories from rejected batch members can be removed. Never recurse here.
        for (const directory of this.directories)
          await rmdir(directory).catch((error: NodeJS.ErrnoException) => {
            if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code ?? ''))
              diagnostics.push({
                ...collision(directory, String(error), 'Check the resource directory.'),
                severity: 'warning',
              });
          });
      }
    }
  }
}
