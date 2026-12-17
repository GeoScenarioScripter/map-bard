// Test-only esbuild entry. It never goes into a package or production publication.
import { Group, Mesh, DoubleSide, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createThreeTier } from '../player/tiers/three/three-tier.js';
import { createAltitudeProjector } from '../player/altitude.js';
import { elevationQueue } from '../player/tiers/three/elevation.js';

const probe = (globalThis.MapBardTestProbe = {
  decodes: 0,
  profiles: 0,
  draws: 0,
  disposals: 0,
  active: new Map(),
});
const parse = GLTFLoader.prototype.parse;
GLTFLoader.prototype.parse = function (...args) {
  probe.decodes++;
  return parse.apply(this, args);
};

async function draw({ layer, origin, signal, data, sample, load }) {
  const group = new Group();
  const feature = data.features.find((f) => f.id === layer.model?.featureIds[0]);
  const location = feature?.geometry.coordinates ?? [0, 0];
  let mesh, geometry, material;
  if (layer.model) {
    const gltf = await load(layer.model.assetId, signal);
    const panel = gltf.scene.children[0];
    if (!panel.material.map?.image) throw Error('Missing decoded texture');
    material = new MeshBasicMaterial({ map: panel.material.map, side: DoubleSide });
    mesh = new Mesh(panel.geometry, material);
    // Enlarge the metre-scale fixture to make all four texels observable.
    mesh.scale.setScalar(920);
    mesh.position.set(-250, -250, 0);
  } else {
    geometry = new PlaneGeometry(460, 460);
    material = new MeshBasicMaterial({ color: 0xff00ff, side: DoubleSide });
    mesh = new Mesh(geometry, material);
  }
  group.add(mesh);
  let height = 0;
  sample(
    [location],
    ([value]) => {
      height = value;
      probe.profiles++;
      group.position.z = origin.position(location, height).z;
    },
    signal,
  );
  const id = layer.runtimeId;
  if (!signal.aborted) probe.active.set(id, group);
  mesh.onBeforeRender = (_r, _s, camera) => {
    probe.draws++;
    probe.camera = camera;
    probe.origin = origin;
  };
  return {
    group,
    update({ phase, opacity }) {
      probe.phase = phase;
      material.opacity = opacity;
      material.transparent = opacity !== 1;
      const { x, y, z } = origin.position(
        layer.model ? location : [(phase - 0.5) * 0.014, 0],
        height,
      );
      group.position.set(x, y, z);
    },
    dispose() {
      geometry?.dispose();
      material.dispose();
      probe.disposals++;
      if (probe.active.get(id) === group) probe.active.delete(id);
    },
  };
}

const create = createThreeTier({ models: draw, particles: draw });
globalThis.MapBardCompiledPlayer.registerTier('three', (context) => {
  const { map, MercatorCoordinate } = context;
  probe.map = map;
  const add = map.addLayer.bind(map);
  map.addLayer = (layer, ...args) => {
    if (layer.id === 'mb-three') {
      const render = layer.render;
      layer.render = function (...input) {
        if (!probe.stalled) return render.apply(this, input);
      };
    }
    return add(layer, ...args);
  };
  if (map.getLayer('place-label')) {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = canvas.height = 14;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00ffff';
    ctx.fillRect(2, 1, 3, 12);
    ctx.fillRect(2, 10, 10, 3);
    map.addImage('local-letter', ctx.getImageData(0, 0, 14, 14));
  }
  const altitude = createAltitudeProjector(map, MercatorCoordinate);
  probe.project = (at, height) => {
    const { x, y, z } = probe.origin.position(at, height);
    const ndc = new Vector3(x, y, z).project(probe.camera);
    const canvas = map.getCanvas();
    const actual = [
      ((ndc.x + 1) * canvas.clientWidth) / 2,
      ((1 - ndc.y) * canvas.clientHeight) / 2,
    ];
    const target = altitude.project(at, height);
    return Math.hypot(actual[0] - target.x, actual[1] - target.y);
  };
  probe.prepare = altitude.prepare;
  const tier = create(context);
  probe.tier = tier;
  probe.measure = async () => {
    const points = Array.from({ length: 4100 }, (_, i) => [(i - 2050) * 0.000001, 0]);
    const queue = elevationQueue(map, () => map.triggerRepaint(), {
      request: (fn) =>
        globalThis.requestAnimationFrame((timestamp) => {
          const time = globalThis.performance.now();
          fn(timestamp);
          const ms = globalThis.performance.now() - time;
          frames++;
          worst = Math.max(worst, ms);
          total += ms;
        }),
    });
    const controller = new globalThis.AbortController();
    const start = globalThis.performance.now();
    let frames = 0,
      worst = 0,
      total = 0,
      done = false;
    queue.subscribe(
      points,
      (values) => {
        done = values.length === points.length && values.every((v) => v === 0);
      },
      controller.signal,
    );
    while ((!done || queue.pending()) && globalThis.performance.now() - start < 15000)
      await new Promise((resolve) => globalThis.requestAnimationFrame(resolve));
    const settled = done && !queue.pending();
    controller.abort();
    return {
      done: settled,
      frames,
      worst,
      total,
      elapsed: globalThis.performance.now() - start,
    };
  };
  return tier;
});
