import type { CompiledParticles, ParticleSource } from '@mapbard/schema';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  GLSL3,
  Group,
  Points,
  RawShaderMaterial,
  RGBAFormat,
} from 'three';
import type { DrawFactory } from './three-tier.js';
import type { Location } from './elevation.js';

type PathData = ParticleSource['data'];

// A single RGBA32F texture holds the paths of all reaches. Position.x/y are
// the inclusive texel range. Each range's cumulative distance runs from 0 to 1.
const vertexShader = `
precision highp float;
precision highp int;
uniform mat4 projectionMatrix;
uniform highp sampler2D uPath;
uniform float phase, morph, size;
in vec3 position;
in vec4 slot; // phase offset, laps, initial mass, final mass
out float weight;
vec4 at(int i) {
  int width = textureSize(uPath,0).x;
  return texelFetch(uPath,ivec2(i%width,i/width),0);
}
void main() {
  weight = clamp(mix(slot.z,slot.w,morph)-position.z,0.,1.);
  if(weight<=0.) {
    gl_Position = vec4(2.,2.,2.,1.);
    gl_PointSize = 0.;
    return;
  }
  float travel = fract(slot.x + phase*slot.y);
  int lo = int(position.x);
  int hi = int(position.y);
  while(hi-lo>1) {
    int mid=(lo+hi)/2;
    if(at(mid).w<=travel) lo=mid;
    else hi=mid;
  }
  vec4 a=at(lo), b=at(hi);
  float t=b.w>a.w ? clamp((travel-a.w)/(b.w-a.w),0.,1.) : 0.;
  gl_Position=projectionMatrix*vec4(mix(a.xyz,b.xyz,t),1.);
  gl_Position.z-=1e-4*gl_Position.w;
  gl_PointSize=size;
}`;

const fragmentShader = `
precision highp float;
in float weight;
uniform vec3 ink, halo;
uniform float coreRadiusSquared;
uniform float opacity;
out vec4 color;
void main() {
  vec2 delta=gl_PointCoord*2.-1.;
  float r=dot(delta,delta);
  if(r>1.)discard;
  float core=1.-smoothstep(coreRadiusSquared,coreRadiusSquared+0.22,r);
  float edge=1.-smoothstep(0.72,1.,r);
  float alpha=mix(0.85*edge,1.,core)*weight*opacity;
  color=vec4(mix(halo,ink,core)*alpha,alpha);
}`;

/** Build stable per-slot ranks and offsets only at bind time. Changing an
 * observation fades the same ranks, independently of animation and terrain. */
export function particleBuffers(data: PathData, options: CompiledParticles, terrain: boolean) {
  const positions: number[] = [];
  const slots: number[] = [];
  const points: Location[] = [];
  const distances: number[] = [];
  const latitude = data.features[0]?.geometry.coordinates[0]?.[1] ?? 0;
  const metresPerPixel =
    (40075016.686 * Math.cos((latitude * Math.PI) / 180)) / (512 * 2 ** options.referenceZoom);
  const longest = data.features.reduce(
    (length, { properties: p }) => Math.max(length, p.toMeters - p.fromMeters),
    0,
  );
  for (const { geometry, properties: p } of data.features) {
    if (!p.slots) continue;
    const start = points.length;
    const coordinates = geometry.coordinates;
    points.push(coordinates[0]!);
    distances.push(0);
    let distance = 0;
    for (let i = 1; i < coordinates.length; i++) {
      const a = coordinates[i - 1]!,
        b = coordinates[i]!;
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const length = Math.hypot(dx * 111320 * Math.cos((a[1] * Math.PI) / 180), dy * 111320);
      // Split original segments, keeping every bend and both ends in the profile.
      const n = terrain ? Math.max(1, Math.ceil(length / 50)) : 1;
      if (points.length + n > 2048 * 2048)
        throw Error('Particle path exceeds 2048² profile samples');
      for (let j = 1; j <= n; j++) {
        points.push(j === n ? b : [a[0] + (dx * j) / n, a[1] + (dy * j) / n]);
        distances.push(distance + (length * j) / n);
      }
      distance += length;
    }
    if (!distance) throw Error('Zero-length particle reach');
    for (let j = start; j < points.length; j++) distances[j] = distances[j]! / distance;

    const pixels = (p.toMeters - p.fromMeters) / metresPerPixel;
    const capacity = Math.min(p.slots, pixels / options.spacingAtMaxPx);
    const maximum = options.domain[1];
    const mass = (value: number) => (maximum > 0 ? capacity * (value / maximum) : 0);
    // The phase duration sets the longest reach's screen speed. Round the
    // shorter reaches to whole laps so playback is seamless at phase 1.
    const laps = Math.min(32, Math.max(1, Math.round(longest / (p.toMeters - p.fromMeters))));
    const before = mass(p.beforeValue ?? p.value),
      after = mass(p.value);
    for (let rank = 0; rank < p.slots; rank++) {
      positions.push(start, points.length - 1, rank);
      slots.push((p.seed + rank * 0.6180339887498949) % 1, laps, before, after);
    }
  }
  return { positions, slots, points, distances };
}

export const particles: DrawFactory = ({ layer, data, map, theme, origin, sample, signal }) => {
  if (!layer.particles) throw Error('Missing flow-particles parameters');
  const { positions, slots, points, distances } = particleBuffers(
    data as PathData,
    layer.particles,
    !!map.getTerrain(),
  );
  const group = new Group();
  if (!points.length) return { group, update() {}, dispose() {} };
  const width = Math.min(2048, points.length),
    height = Math.ceil(points.length / width);
  const texels = new Float32Array(width * height * 4);
  const texture = new DataTexture(texels, width, height, RGBAFormat, FloatType);
  const scales = points.map((point, i) => {
    const { x, y, k } = origin.position(point);
    texels.set([x, y, 0, distances[i]!], 4 * i);
    return k;
  });
  texture.needsUpdate = true;
  sample(
    points,
    (values) => {
      values.forEach((elevation, i) => {
        texels[4 * i + 2] = elevation * scales[i]!;
      });
      texture.needsUpdate = true;
    },
    signal,
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('slot', new BufferAttribute(new Float32Array(slots), 4));
  const atlas = theme.preset === 'atlas',
    night = theme.preset === 'night';
  const uniforms = {
    uPath: { value: texture },
    phase: { value: 0 },
    morph: { value: 1 },
    opacity: { value: 1 },
    size: { value: 4 },
    // A wider ink centre survives the light paper and thin river line in atlas.
    // Keep the same outer diameter, halo and spacing as the other themes.
    coreRadiusSquared: { value: atlas ? 0.47 : 0.3 },
    ink: { value: new Color(night ? '#fff3c4' : atlas ? '#9a3b1c' : theme.colors.accent) },
    halo: { value: new Color(night ? '#f2b84b' : atlas ? '#fbf5e8' : theme.colors.page) },
  };
  const material = new RawShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    glslVersion: GLSL3,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const dots = new Points(geometry, material);
  dots.onBeforeRender = () => {
    const canvas = map.getCanvas();
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    uniforms.size.value = ratio * (4 + Math.min(1, Math.max(0, (map.getZoom() - 8) / 1.4)));
  };
  group.add(dots);
  return {
    group,
    update({ phase, morph, opacity }) {
      uniforms.phase.value = phase;
      uniforms.morph.value = morph;
      uniforms.opacity.value = opacity;
    },
    dispose() {
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
};
