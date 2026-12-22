import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from './v4-probe.mjs';

test('V4 hardware timings require a full sample and the unmodified threshold', () => {
  const stats = { frames: 240, p99Ms: 16.7 };
  assert.equal(verdict('ANGLE Intel Arc', stats, false).passed, true);
  for (const renderer of [
    'unavailable',
    'ANGLE SwiftShader',
    'llvmpipe',
    'Microsoft Basic Render Driver',
    '',
  ])
    assert.equal(verdict(renderer, stats, false).passed, false);
  assert.equal(verdict('ANGLE Intel Arc', stats, true).passed, false);
  assert.equal(verdict('ANGLE Intel Arc', { ...stats, frames: 239 }, false).passed, false);
  assert.equal(verdict('ANGLE Intel Arc', { ...stats, p99Ms: 16.8 }, false).passed, false);
});
