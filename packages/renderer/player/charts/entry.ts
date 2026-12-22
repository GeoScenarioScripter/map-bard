import type { registerFeature } from '../features.js';

const api = (globalThis as { MapBardCompiledPlayer?: { registerFeature?: typeof registerFeature } })
  .MapBardCompiledPlayer;
if (!api?.registerFeature) throw Error('Load player.js before vendor/tier-charts.js');
api.registerFeature('charts', () => {
  throw new Error('Chart rendering is not available in this player.');
});
