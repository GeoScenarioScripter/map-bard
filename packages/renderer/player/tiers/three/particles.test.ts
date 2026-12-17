import { describe, it, expect } from 'vitest';
import type { CompiledParticles, ParticleSource } from '@mapbard/schema';
import { particleBuffers } from './particles.js';

const options: CompiledParticles = {
  domain: [0, 4],
  unit: 'units',
  referenceZoom: 12,
  spacingAtMaxPx: 14.56,
  speed: 'medium',
  legend: 'Synthetic',
};

function data(count = 2): ParticleSource['data'] {
  return {
    type: 'FeatureCollection',
    features: Array.from({ length: count }, (_, i) => ({
      type: 'Feature',
      id: String(i),
      geometry: {
        type: 'LineString',
        coordinates: [
          [i / 100, 0],
          [(i + 1) / 100, 0],
        ],
      },
      properties: {
        fromMeters: i * 1113.2,
        toMeters: (i + 1) * 1113.2,
        observationId: String(i),
        slots: 4,
        seed: i / count,
        beforeValue: i === 0 ? 4 : 2,
        value: i === 0 ? 2 : 0,
      },
    })),
  };
}

describe('particle GPU inputs', () => {
  it('keeps each original slot and fades a single fractional slot per reach', () => {
    const { slots, positions } = particleBuffers(data(), options, false);
    expect(positions).toHaveLength(8 * 3);
    const weights = (t: number) => {
      const sums = [0, 0];
      for (let j = 0; j < 8; j++) {
        const mass = slots[4 * j + 2]! * (1 - t) + slots[4 * j + 3]! * t;
        const rank = positions[3 * j + 2]!;
        const reach = Math.floor(j / 4);
        sums[reach] = sums[reach]! + Math.max(0, Math.min(1, mass - rank));
      }
      return sums;
    };
    expect([0, 0.25, 0.5, 1].map(weights)).toEqual([
      [4, 2],
      [3.5, 1.5],
      [3, 1],
      [2, 0],
    ]);
    expect(particleBuffers(data(), { ...options, domain: [0, 0] }, false).slots[2]).toBe(0);
  });
  it('supports five or more reaches with ≤50 m terrain profiles, preserving the same ranks and phases', () => {
    const flat = particleBuffers(data(5), options, false);
    const terrain = particleBuffers(data(5), options, true);
    expect(flat.slots).toEqual(terrain.slots);
    expect(flat.points).toHaveLength(10);
    expect(terrain.points).toHaveLength(5 * 24);
    expect(terrain.positions.slice(-3)).toEqual([96, 119, 3]);
    expect(terrain.distances[96]).toBe(0);
    expect(terrain.distances[119]).toBe(1);
    expect(terrain.distances[97]! * 1113.2).toBeLessThanOrEqual(50);
  });
});
