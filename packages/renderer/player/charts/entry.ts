import { mountChart } from './chart.js';
import type { registerFeature } from '../features.js';

const api = (globalThis as { MapBardCompiledPlayer?: { registerFeature?: typeof registerFeature } })
  .MapBardCompiledPlayer;
if (!api?.registerFeature) throw Error('Load player.js before vendor/tier-charts.js');
api.registerFeature('charts', mountChart);
