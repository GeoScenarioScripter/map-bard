/**
 * @mapbard/core — the MapBard pipeline.
 *
 * Project I/O, profiling, validation and compilation are model-free.
 */
import { parseGeoNarrative, type GeoNarrative } from '@mapbard/schema';

export * from './inspect/index.js';
export { loadProject } from './project/load.js';
export {
  loadProjectV2,
  refreshProjectLock,
  prepareResourceRegistration,
  parseProjectManifestV2,
  recordProjectCompilation,
} from './project/format-v2.js';
export { readLocalModel } from './project/model-input.js';
export { migrateProject } from './project/migrate.js';
export { validateProject } from '@mapbard/schema';
export { compileProject, COMPILER_VERSION } from './compile/compile.js';
export { READY_V2_TECHNIQUES, compilerReady } from './compile/dispatch.js';
export { critiqueProject } from './compile/critique.js';
export { POINT_SYMBOL_RADIUS, POINT_SYMBOL_STROKE, pointSymbolRadius } from './compile/callouts.js';

/** Parse + validate an external object into a `GeoNarrative`. */
export function loadNarrative(input: unknown): GeoNarrative {
  return parseGeoNarrative(input);
}

export {
  loadProjectAny,
  loadProjectV3,
  refreshProjectLockV3,
  recordProjectCompilationV3,
  prepareResourceRegistrationV3,
} from './project/format-v3.js';
export { parseProjectManifestV3 } from './project/format-v2.js';
export { explainClaim } from './evidence/calculate.js';
export { lintNumbers } from './evidence/lint.js';
