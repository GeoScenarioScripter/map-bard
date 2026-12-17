import { readFileSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';
import { describe, it, expect, vi } from 'vitest';
import { Group, Mesh, PlaneGeometry, MeshBasicMaterial, Texture } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { embedded, modelCache } from './assets.js';

const rows = ['a', 'b'].map((id) => ({ id, sha256: 'digest', base64: '' }));
function example() {
  const image = { close: vi.fn() };
  const texture = new Texture();
  texture.image = image;
  const scene = new Group();
  const mesh = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ map: texture }));
  const disposal = [mesh.geometry, mesh.material, texture].map((item) => vi.spyOn(item, 'dispose'));
  scene.add(mesh, mesh.clone());
  return { gltf: { scene, scenes: [scene] } as GLTF, disposal: [...disposal, image.close] };
}
describe('three IIFE and assets', () => {
  it('requires the player and registers once', () => {
    const source = readFileSync('dist/vendor/tier-three.js', 'utf8');
    expect(source).toContain('Arseny Kapoulkine');
    expect(source).toContain('three.js authors');
    const env = { TextDecoder, TextEncoder, URL, atob, console, setTimeout, clearTimeout };
    const script = new Script(source);
    expect(() => script.runInNewContext({ ...env })).toThrow(/Load player/);
    runInNewContext(readFileSync('dist/player/player.js', 'utf8'), env);
    script.runInNewContext(env);
    expect(() => script.runInNewContext(env)).toThrow(/already registered/);
  });
  it('rejects linked buffers and images, including data URIs', () => {
    const bytes = readFileSync('../../fixtures/v3-foundation/panel.glb');
    embedded(bytes);
    for (const key of ['buffers', 'images', 'extras']) {
      const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      if (key === 'extras') json.extras = { uri: 'https://example.org/credit' };
      else json[key][0].uri = 'data:text/plain,test';
      const body = Buffer.from(JSON.stringify(json));
      const glb = Buffer.concat([bytes.subarray(0, 20), body]);
      glb.writeUInt32LE(glb.length, 8);
      glb.writeUInt32LE(body.length, 12);
      if (key === 'extras') embedded(glb);
      else expect(() => embedded(glb)).toThrow(/embedded/);
    }
    expect(() => embedded(bytes.subarray(0, 20))).toThrow(/header/);
  });
  it('shares one decode by digest and releases resources once after the last user', async () => {
    const { gltf, disposal } = example();
    const parse = vi.fn(async () => gltf);
    const cache = modelCache(rows, parse);
    const first = new AbortController(),
      second = new AbortController();
    const pending = cache('a', first.signal);
    expect(cache('b', second.signal)).toBe(pending);
    expect(await pending).toBe(gltf);
    first.abort();
    expect(parse).toHaveBeenCalledTimes(1);
    for (const dispose of disposal) expect(dispose).not.toHaveBeenCalled();
    second.abort();
    for (const dispose of disposal) expect(dispose).toHaveBeenCalledTimes(1);
  });
  it('allows retry after failure, and reclaims a late result', async () => {
    const { gltf, disposal } = example();
    const cache = modelCache(rows, vi.fn(async () => gltf).mockRejectedValueOnce(Error('decode')));
    const first = new AbortController(),
      second = new AbortController();
    await expect(cache('a', first.signal)).rejects.toThrow('decode');
    const pending = cache('b', second.signal);
    first.abort();
    second.abort();
    await pending;
    for (const dispose of disposal) expect(dispose).toHaveBeenCalledTimes(1);
  });
});
