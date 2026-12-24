// Unit of analysis: one code per specimen. Repeated diagnostics at multiple
// locations do not inflate recall. Additional codes count against precision.
export function score(pairs, codes, label = 'code') {
  const samples = pairs.filter((p) => p[label]);
  const rows = codes.map((code) => {
    let tp = 0,
      fp = 0,
      fn = 0;
    for (const p of samples) {
      if (p.clean.some((d) => d.code === code)) fp++;
      const detected = p.mutant.some((d) => d.code === code);
      if (p[label] === code) {
        if (detected) tp++;
        else fn++;
      } else if (detected) fp++;
    }
    return { code, ...metrics(tp, fp, fn) };
  });
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const flagged = samples.filter((p) => p.clean.length).length;
  return {
    pairs: samples.length,
    flagged,
    cleanFpr: divide(flagged, samples.length),
    ...metrics(sum('tp'), sum('fp'), sum('fn')),
    rows,
  };
}
function divide(n, d) {
  return d ? n / d : null;
}
function metrics(tp, fp, fn) {
  return {
    tp,
    fp,
    fn,
    precision: divide(tp, tp + fp),
    recall: divide(tp, tp + fn),
    f1: divide(2 * tp, 2 * tp + fp + fn),
  };
}

export function table(result) {
  const line = (r) =>
    [
      r.code,
      r.tp,
      r.fp,
      r.fn,
      ...[r.precision, r.recall, r.f1].map((n) => (n === null ? '—' : n.toFixed(4))),
    ].join(' | ');
  return [
    '| Code | TP | FP | FN | Precision | Recall | F1 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...[...result.rows, { code: 'Micro', ...result }].map((r) => '| ' + line(r) + ' |'),
  ].join('\n');
}
