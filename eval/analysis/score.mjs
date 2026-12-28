import { readFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { scale } from '../rubric/blind-pack.mjs';

function number(value, max) {
  if (typeof value !== 'string') throw Error('Invalid response');
  const trimmed = value.trim();
  if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed))
    throw Error('Invalid response');
  const parsed = Number(trimmed);
  if (
    !Number.isFinite(parsed) ||
    parsed < 0 ||
    parsed > max ||
    (max <= 100 && !Number.isInteger(parsed))
  )
    throw Error('Invalid response');
  return parsed;
}
export function score(key, forms, kind) {
  if (Object.values(key).some((item) => item.phase === 'rehearsal' || item.metadataOnly))
    throw Error('Inspection only. No ratings.');
  if (!forms.length || !['expert', 'reader'].includes(kind)) throw Error('Expected response files');
  const people = new Set();
  return forms.flatMap(({ participant, rater, responses }) => {
    const id = kind === 'reader' ? participant : rater;
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) || people.has(id))
      throw Error('Invalid or repeated pseudonym');
    people.add(id);
    const sequence = key[responses[0]?.id]?.sequence;
    if (
      responses.length !== (kind === 'reader' ? 3 : Object.keys(key).length) ||
      new Set(responses.map((r) => r.id)).size !== responses.length
    )
      throw Error('Incomplete response set');
    return responses.map((r, i) => {
      const item = key[r.id];
      if (!item) throw Error('Unknown question');
      const { task, condition, period, model, repeat, phase } = item;
      if (kind === 'reader') {
        if (
          !sequence ||
          sequence !== item.sequence ||
          item.folder !== key[responses[0].id].folder ||
          period !== i + 1
        )
          throw Error('Incorrect sequence or order');
        const confidence = [number(r.claim0, 100), number(r.claim1, 100)];
        if (
          ![r.elapsedMs, r.visibleMs, r.sourceOpens, r.popoverOpens].every(
            (n) => Number.isSafeInteger(n) && n >= 0,
          ) ||
          r.visibleMs > r.elapsedMs ||
          typeof r.attention !== 'boolean' ||
          (condition === 'R3') !== r.popoverOpens > 0
        )
          throw Error('Invalid reader telemetry');
        const supported = confidence[item.supported],
          unsupported = confidence[1 - item.supported];
        return {
          phase,
          participant,
          task,
          condition,
          period,
          sequence,
          variant: item.variant,
          verification: Number(number(r.amount, 10000000) === item.expected),
          detection: Number(number(r.proof, 1) === item.planted),
          supported,
          unsupported,
          eci: supported - unsupported,
          visibleMs: r.visibleMs,
          sourceOpens: r.sourceOpens,
          popoverOpens: r.popoverOpens,
          attention: Number(r.attention),
        };
      }
      if (!phase || !model || !repeat) throw Error('Wrong scoring key');
      const scores = Object.fromEntries(
        Object.entries(scale).map(([field, [max]]) => [field, number(r.scores[field], max)]),
      );
      if (
        item.guess ? !['imperative', 'declarative', 'unknown'].includes(r.guess) : r.guess !== null
      )
        throw Error('Missing or unexpected guess');
      const correct = condition === 'C1' ? 'imperative' : 'declarative';
      return {
        phase,
        rater,
        specimen: r.id,
        task,
        model,
        condition,
        repeatId: repeat,
        ...scores,
        total: Object.values(scores).reduce((a, b) => a + b),
        bang: r.guess === null ? '' : r.guess === 'unknown' ? 0 : r.guess === correct ? 1 : -1,
      };
    });
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [kind, file, ...paths] = process.argv.slice(2);
  const read = (path) => JSON.parse(readFileSync(path));
  const rows = score(read(file), paths.map(read), kind);
  process.stdout.write(
    [Object.keys(rows[0]), ...rows.map(Object.values)].map((row) => row.join(',')).join('\n') +
      '\n',
  );
}
