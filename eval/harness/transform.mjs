// Runs only in the disposable, networkless transform container. No runtime packages mounted.
import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';
const raw = {};
for (const file of readdirSync('.')) {
  if (file.endsWith('.glb')) {
    raw[file] = readFileSync(file, 'base64');
    continue;
  }
  const text = readFileSync(file, 'utf8');
  raw[file] = file.endsWith('json') ? JSON.parse(text) : text;
}
const body = readFileSync(0, 'utf8');
const result = Function('raw', '"use strict";\n' + body)(raw);
process.stdout.write(JSON.stringify(result));
