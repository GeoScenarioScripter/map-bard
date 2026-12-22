import {
  V2_TECHNIQUES,
  V3_TECHNIQUES,
  V4_CAPABILITY_IDS,
  type V3Technique,
  type V2Technique,
} from '@mapbard/schema';
import { AGGREGATE_READY, compileHexbin } from './aggregate.js';
import { CHANGE_READY, compileChange } from './change.js';
import { FLOWS_READY, compileArc, compileTrip } from './flows.js';
import { HEIGHT_READY, compileColumn, compileExtrusion } from './height.js';
import { compileModel, MODELS_READY } from './models.js';
import { compileParticles, PARTICLES_READY } from './particles.js';
import type { TechniqueCompiler } from './techniques.js';

type Extension = V2Technique | V3Technique;

/** Each optional technique owns its compiler and readiness declaration. */
export const TECHNIQUE_COMPILERS: Record<Extension, TechniqueCompiler> = {
  column: compileColumn,
  extrusion: compileExtrusion,
  change: compileChange,
  hexbin: compileHexbin,
  arc: compileArc,
  trip: compileTrip,
  model: compileModel,
  'flow-particles': compileParticles,
};

/** V2 techniques whose module is implemented; the rest still answer CAPABILITY_UNSUPPORTED. */
export const READY_V2_TECHNIQUES: readonly V2Technique[] = [
  ...HEIGHT_READY,
  ...CHANGE_READY,
  ...AGGREGATE_READY,
  ...FLOWS_READY,
];

const THREE_D: readonly V2Technique[] = ['column', 'extrusion', 'change', 'hexbin'];

const ready = new Set<Extension>([...READY_V2_TECHNIQUES, ...PARTICLES_READY, ...MODELS_READY]);
/** Capability IDs and track properties, with the techniques that make them usable. */
const NEEDS: Partial<Record<string, readonly Extension[]>> = {
  'flow.particles': ['flow-particles'],
  'object.model': ['model'],
  'motion.phase': V3_TECHNIQUES,
  phase: V3_TECHNIQUES,
  'height.column': ['column'],
  'height.extrusion': ['extrusion'],
  'change.symbol': ['change'],
  'aggregate.hexbin': ['hexbin'],
  'flow.arc': ['arc'],
  'flow.trip': ['trip'],
  'motion.grow': THREE_D,
  'motion.morph': THREE_D,
  'motion.trail': ['trip'],
  grow: THREE_D,
  morph: THREE_D,
  trail: ['trip'],
  ...Object.fromEntries(
    [...V2_TECHNIQUES, ...V3_TECHNIQUES].map((technique) => [technique, [technique]]),
  ),
};

/**
 * Whether a technique, capability ID or track property compiles today. V1 names always do; a
 * V2 name does once one of the techniques it needs is ready, so `capabilities` never lists stubs.
 */
export function compilerReady(name: string): boolean {
  if (V4_CAPABILITY_IDS.some((id) => id === name || id === 'layout.' + name)) return false;
  const needs = Object.hasOwn(NEEDS, name) ? NEEDS[name] : undefined;
  return !needs || needs.some((technique) => ready.has(technique));
}
