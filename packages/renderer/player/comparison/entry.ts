import type { registerFeature } from '../features.js';

const api = (globalThis as { MapBardCompiledPlayer?: { registerFeature?: typeof registerFeature } })
  .MapBardCompiledPlayer;
if (!api?.registerFeature) throw Error('Load player.js before vendor/tier-compare.js');
api.registerFeature('compare', () => {
  throw new Error('Comparison rendering is not available in this player.');
});
