// Each clean phrase is actually linted in a published text field. The edit
// must be caught on that field, even where it reuses an exact metadata value.
const cases = [
  ['hemisphere', '65° N', '65° S'],
  ['precision', '65° N', '65.0° N'],
  ['identifier', 'Station 1282', 'Site 1282'],
  ['identifier-unit', 'Station 1282', 'Station 1282 km'],
  ['identifier-decimal', 'Station 1282', 'Station 1282.5'],
  ['url', 'ABC (2026)', 'ABC (1234)'],
  ['citation', 'ABC (2026)', 'DEF (2026)'],
  ['license', 'CC BY 4.0', 'CC BY 4.1'],
  ['range', '2015–2024', '2015–2025'],
  ['short-range', '2022/23', '2022/24'],
  ['day', '1 January', '2 January'],
  ['confidence', '95% confidence', '96% confidence'],
  ['percentage', '95% confidence', 'The share rose 95%'],
  ['threshold', 'Threshold of magnitude 4.8', 'Threshold of depth 4.8'],
  ['threshold-exp', 'Threshold of magnitude 4.8', 'Threshold of magnitude 4.8e2'],
  ['measurement', 'Magnitude 4.8 and above', 'Magnitude 4.8'],
  ['age', 'Residents under 19', 'Under 19'],
  ['age-limit', 'Residents under 19', 'Residents under 20'],
  ['base', 'Per 10,000 residents', 'Per 100,000 residents'],
  ['count', '2 sites', '3 sites'],
  ['grid', '1 km grid', '2 km grid', 'hexbin'],
  ['trail', '48-hour trail', '47-hour trail', 'trip'],
  ['filter', 'height >= 1', 'height > 1', 'models'],
  ['confidence-level', '90% CI', '91% CI', 'evidence'],
  ['unbound', '90% margins of error', '77,161 people', 'evidence', 'CLAIM_NUMBER_UNBOUND'],
];

export const boundaries = cases.map(
  ([id, control, edit, kind = 'metadata', code = 'CLAIM_NUMBER_CONTRADICTED']) => ({
    id: 'metadata-' + id,
    kind,
    code,
    original: code,
    prepare: (p) => {
      p.story.scenes[0].title = control;
      if (id === 'filter')
        p.story.scenes[0].layers[0].filter = { attribute: 'height', op: '>=', value: 1 };
    },
    mutate: (p) => (p.story.scenes[0].title = edit),
  }),
);
