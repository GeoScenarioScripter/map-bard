import { LoadingManager, type Mesh, type Texture, type Material } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ModelPayload } from '../../tiers.js';

// Never let a GLB supplied directly to the renderer turn into a network request.
export function embedded(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.getUint32(12, true);
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== bytes.length ||
    view.getUint32(16, true) !== 0x4e4f534a ||
    size > bytes.length - 20
  )
    throw Error('Invalid GLB header');
  const json = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(20, 20 + size)),
  );
  for (const record of [...(json.buffers ?? []), ...(json.images ?? [])])
    if (Object.hasOwn(record, 'uri')) throw Error('Model must use embedded buffer views only');
  for (const image of json.images ?? [])
    if (
      !Number.isSafeInteger(image.bufferView) ||
      !['image/png', 'image/jpeg'].includes(image.mimeType)
    )
      throw Error('Model requires an embedded PNG or JPEG');
}

export function releaseScene(gltf: GLTF): void {
  const geometries = new Set<Mesh['geometry']>(),
    materials = new Set<Material>(),
    textures = new Set<Texture>();
  for (const scene of gltf.scenes)
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      for (const mat of [mesh.material].flat()) materials.add(mat);
    });
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value);
    mat.dispose();
  }
  const images = new Set<ImageBitmap>();
  for (const texture of textures) {
    if (texture.image) images.add(texture.image as ImageBitmap);
    texture.dispose();
  }
  for (const image of images) image.close?.();
  for (const geometry of geometries) geometry.dispose();
}

async function decode(row: ModelPayload): Promise<GLTF> {
  const bytes = Uint8Array.from(atob(row.base64), (c) => c.charCodeAt(0));
  embedded(bytes);
  const manager = new LoadingManager();
  const urls = new Set<string>();
  let failed = false;
  manager.setURLModifier((url) => {
    if (!url.startsWith('blob:')) throw Error('Model dependency is not an embedded image');
    urls.add(url);
    return url;
  });
  manager.onError = () => {
    failed = true;
  };
  try {
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(bytes.buffer, '');
    if (failed) {
      releaseScene(gltf);
      throw Error('Model texture decode failed');
    }
    return gltf;
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}

// Each binding owns a transform and borrows the decoded geometry until its abort signal.
export function modelCache(rows: readonly ModelPayload[], parse = decode) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  type Entry = { users: number; pending: Promise<GLTF>; decoded?: GLTF };
  const active = new Map<string, Entry>();
  return (id: string, signal: AbortSignal) => {
    const row = byId.get(id);
    if (!row || signal.aborted) throw Error('Model unavailable: ' + id);
    const key = row.sha256;
    let entry = active.get(key);
    if (!entry) {
      const created: Entry = { users: 0, pending: parse(row) };
      active.set(key, created);
      created.pending.then(
        (result) => {
          if (!created.users) releaseScene(result);
          else created.decoded = result;
        },
        () => {
          if (active.get(key) === created) active.delete(key);
        },
      );
      entry = created;
    }
    const lease = entry;
    lease.users++;
    signal.addEventListener(
      'abort',
      () => {
        if (--lease.users) return;
        if (active.get(key) === lease) active.delete(key);
        if (lease.decoded) releaseScene(lease.decoded);
      },
      { once: true },
    );
    return lease.pending;
  };
}
