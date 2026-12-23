import { createEvidence } from './reader.js';

// Unlike charts, the reader also owns static prose before and between scene visits.
const api = (globalThis as { MapBardCompiledPlayer?: { createEvidence?: typeof createEvidence } })
  .MapBardCompiledPlayer;
if (!api) throw Error('Load player.js before vendor/tier-evidence.js');
if (api.createEvidence) throw Error('Evidence reader already registered');
api.createEvidence = createEvidence;
