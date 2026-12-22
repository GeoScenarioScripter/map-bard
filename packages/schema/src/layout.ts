import { z } from 'zod';

/** Authored templates. The CLI lists only those the player can render. */
export const LAYOUT_TEMPLATES = [
  'sidecar',
  'overlay-cards',
  'full-bleed',
  'split',
  'chapter',
] as const;

/** Viewports at or below this width use the phone frame. */
export const PHONE_MAX_WIDTH = 640;

const LayoutFrameSchema = z
  .object({
    /**
     * `left-column`: a solid text column; `left-float`: floating cards on the left;
     * `bottom-caption`: short captions along the bottom; `bottom-sheet`: the phone sheet.
     */
    card: z.enum(['left-column', 'left-float', 'bottom-caption', 'bottom-sheet']),
    /** Card (or column) width in CSS pixels; bottom placements use it as a maximum. */
    cardWidth: z.number().finite().positive(),
    /** Space between cards, panels and the screen edge, in CSS pixels. */
    gutter: z.number().finite().nonnegative(),
    /** Screen edge reserved for the card; the player applies it as camera padding. */
    reserve: z
      .object({
        edge: z.enum(['left', 'bottom']),
        size: z.number().finite().positive(),
        unit: z.enum(['px', 'vh', 'vw']),
      })
      .strict(),
    /** Edge where legends, controls and media stack; their measured size also pads the camera. */
    rail: z.enum(['right', 'top']),
  })
  .strict();

export const ResolvedLayoutSchema = z
  .object({
    template: z.enum(LAYOUT_TEMPLATES),
    phoneMaxWidth: z.literal(PHONE_MAX_WIDTH),
    desktop: LayoutFrameSchema,
    phone: LayoutFrameSchema,
  })
  .strict()
  .superRefine(({ template, desktop, phone }, ctx) => {
    if (template === 'split') {
      if (
        desktop.card !== 'left-column' ||
        desktop.reserve.edge !== 'left' ||
        desktop.reserve.unit !== 'vw' ||
        desktop.reserve.size !== 50
      )
        ctx.addIssue({
          code: 'custom',
          path: ['desktop'],
          message: 'Split requires a left column reserving 50vw on desktop.',
        });
      if (
        phone.card !== 'bottom-sheet' ||
        phone.reserve.edge !== 'bottom' ||
        phone.reserve.unit !== 'vh' ||
        phone.reserve.size !== 42
      )
        ctx.addIssue({
          code: 'custom',
          path: ['phone'],
          message: 'Split requires a bottom sheet reserving 42vh on phones.',
        });
      return;
    }
    for (const [key, frame] of [
      ['desktop', desktop],
      ['phone', phone],
    ] as const)
      if (frame.reserve.unit === 'vw')
        ctx.addIssue({
          code: 'custom',
          path: [key, 'reserve', 'unit'],
          message: 'Only split desktop frames may reserve viewport width.',
        });
  });

export type LayoutTemplate = (typeof LAYOUT_TEMPLATES)[number];
export type LayoutFrame = z.infer<typeof LayoutFrameSchema>;
export type ResolvedLayout = z.infer<typeof ResolvedLayoutSchema>;
