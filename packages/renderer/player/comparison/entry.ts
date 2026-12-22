import { mountComparison } from './index.js';
import type { registerFeature } from '../features.js';

const api = (globalThis as { MapBardCompiledPlayer?: { registerFeature?: typeof registerFeature } })
  .MapBardCompiledPlayer;
if (!api?.registerFeature) throw Error('Load player.js before vendor/tier-compare.js');
api.registerFeature('compare', mountComparison);
