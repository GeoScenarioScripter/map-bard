import type { ResolvedTheme } from '@mapbard/schema';
import { DirectionalLight, HemisphereLight, type Scene } from 'three';

/** One light rig for all model bindings. MapLibre uses a 1.15-long light vector;
 * the π compensates for Lambert's normalisation. Local axes are east, north, up. */
export function addLights(scene: Scene, light: ResolvedTheme['light']) {
  const { color, intensity } = light;
  const az = (light.azimuth * Math.PI) / 180;
  const alt = (light.altitude * Math.PI) / 180;
  const sun = new DirectionalLight(color, Math.PI * 1.15 * intensity);
  sun.position.set(Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt));
  scene.add(sun, new HemisphereLight(color, color, Math.PI * (1 - intensity)));
}
