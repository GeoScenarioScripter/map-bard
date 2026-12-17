import type { registerTier } from '../../tiers.js';
import { createThreeTier } from './three-tier.js';
import { particles } from './particles.js';
import { addLights } from './lights.js';
import { models } from './models.js';

const api = (globalThis as { MapBardCompiledPlayer?: { registerTier?: typeof registerTier } })
  .MapBardCompiledPlayer;
if (!api?.registerTier) throw Error('Load player.js before vendor/tier-three.js');
api.registerTier('three', createThreeTier({ particles, models, addLights }));
