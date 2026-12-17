import type { DrawFactory } from './three-tier.js';
export const models: DrawFactory = ({ layer }) => {
  throw Error('Unsupported model draw for ' + layer.runtimeId);
};
