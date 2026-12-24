import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { URL } from 'node:url';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function shuffle(rows) {
  const result = [...rows];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function writePage(directory, run, data, head = '') {
  const script = run.toString();
  if (/<\/script/i.test(script)) throw Error('Unsafe script');
  writeFileSync(
    join(directory, 'index.html'),
    `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>Field notes · Review</title>
<style>${readFileSync(new URL('./study.css', import.meta.url), 'utf8')}</style>
${head}
<main></main>
<script>(${script})(${JSON.stringify(data).replaceAll('<', '\\u003c')},${save.toString()})</script></html>`,
  );
}

function save(rows) {
  const link = globalThis.document.createElement('a');
  link.href = globalThis.URL.createObjectURL(
    new globalThis.Blob([JSON.stringify(rows)], { type: 'application/json' }),
  );
  link.download = 'responses.json';
  link.click();
  globalThis.setTimeout(() => globalThis.URL.revokeObjectURL(link.href), 2000);
}
