import type { DrawFactory } from './three-tier.js';
export const particles: DrawFactory = ({ layer }) => {
  throw Error('Unsupported flow-particles draw for ' + layer.runtimeId);
};
