import {
  Camera,
  ColorManagement,
  LinearSRGBColorSpace,
  Matrix4,
  Scene,
  WebGLRenderer,
} from 'three';
import type { CustomLayerInterface, Map as LibreMap, MercatorCoordinate } from 'maplibre-gl';
import type { Location } from './elevation.js';

export function originTransform(mercator: typeof MercatorCoordinate, center: Location) {
  const origin = mercator.fromLngLat([...center], 0);
  const scale = origin.meterInMercatorCoordinateUnits();
  const matrix = new Matrix4()
    .makeTranslation(origin.x, origin.y, 0)
    .multiply(new Matrix4().makeScale(scale, -scale, scale));
  return {
    matrix,
    position(at: Location, altitude = 0) {
      const point = mercator.fromLngLat([...at], altitude);
      return {
        x: (point.x - origin.x) / scale,
        y: -(point.y - origin.y) / scale,
        z: point.z / scale,
        k: point.meterInMercatorCoordinateUnits() / scale,
      };
    },
  };
}

export function customLayer(
  map: LibreMap,
  origin: ReturnType<typeof originTransform>,
  hooks: {
    drew: () => void;
    removed: () => void;
    error: (error: Error) => void;
  },
) {
  const id = 'mb-three';
  const scene = new Scene(),
    camera = new Camera();
  let renderer: WebGLRenderer | undefined;
  let disposed = false;
  let drawn = false;
  const layer: CustomLayerInterface = {
    id,
    type: 'custom',
    renderingMode: '3d',
    onAdd(_map, gl) {
      ColorManagement.enabled = false;
      renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl });
      // MapLibre shades in display values. Disabling colour management alone
      // leaves the renderer's final linear-to-sRGB shader conversion enabled.
      renderer.outputColorSpace = LinearSRGBColorSpace;
      renderer.autoClear = false;
    },
    render(gl, args) {
      if (disposed || !renderer) return;
      try {
        const projection = args.defaultProjectionData?.mainMatrix;
        if (!projection || projection.length !== 16)
          throw Error('Missing Mercator projection matrix');
        camera.projectionMatrix.fromArray(projection).multiply(origin.matrix);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

        renderer.resetState();
        renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        renderer.render(scene, camera);
        drawn = true;
        hooks.drew();
      } catch (error) {
        hooks.error(Error('Three layer render failed: ' + String(error)));
      }
    },
    onRemove() {
      release();
    },
  };
  function release() {
    if (disposed) return;
    disposed = true;
    hooks.removed();
    scene.clear();
    renderer?.dispose();
    renderer = undefined;
  }
  const before = map
    .getStyle()
    .layers?.find((l) => l.type === 'symbol' && /label|place/i.test(l.id));
  map.addLayer(layer, before?.id);
  return {
    scene,
    projection: () => (drawn && !disposed ? camera.projectionMatrix : undefined),
    dispose() {
      if (disposed) return;
      if (map.getLayer(id)) map.removeLayer(id);
      release();
    },
  };
}
