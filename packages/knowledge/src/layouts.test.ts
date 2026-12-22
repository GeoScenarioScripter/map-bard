import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES, ResolvedLayoutSchema, projectJsonSchema } from '@mapbard/schema';
import { resolveLayout } from './layouts.js';

describe('layout contracts', () => {
  it('lists each template in mapbard.json and validates the resolved frames', () => {
    expect(projectJsonSchema()).toHaveProperty(
      ['definitions', 'mapbard.json', 'properties', 'layout', 'enum'],
      LAYOUT_TEMPLATES,
    );
    for (const template of LAYOUT_TEMPLATES) {
      const layout = resolveLayout(template);
      expect(ResolvedLayoutSchema.parse(layout)).toEqual(layout);
    }
  });

  it('keeps chapter data scenes in the sidecar frame', () => {
    expect(resolveLayout('chapter')).toEqual({ ...resolveLayout('sidecar'), template: 'chapter' });
  });

  it('rejects tampered split reserves and viewport width on other frames', () => {
    const split = resolveLayout('split');
    const wrongWidth = resolveLayout('split');
    wrongWidth.desktop.reserve.size = 49;
    const wrongUnit = resolveLayout('split');
    wrongUnit.desktop.reserve.unit = 'px';
    const wrongPhone = resolveLayout('split');
    wrongPhone.phone.reserve.unit = 'vw';
    const wrongEdge = resolveLayout('split');
    wrongEdge.desktop.reserve.edge = 'bottom';
    for (const layout of [
      wrongWidth,
      wrongUnit,
      wrongPhone,
      wrongEdge,
      { ...split, template: 'chapter' },
    ])
      expect(ResolvedLayoutSchema.safeParse(layout).success).toBe(false);
  });
});
