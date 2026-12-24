// Private engineering gallery. Copy recorded PNGs only. No authored markup or scripts.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { digest, external, inventory, json, save } from '../../harness/inputs.mjs';
import { summarize } from './summarize.mjs';
import { PNG } from 'playwright-core/lib/utilsBundle';

const names = {
  T4: 'Earthquakes across the Americas',
  T1: 'Potomac discharge',
  T5: 'Population and age',
  T7: 'Timorion Glacier',
  T8: 'English cities',
};
const arms = {
  C1: 'Browser baseline',
  C2: 'Schema',
  'C2.5': 'Evidence',
  C3: 'Static checks',
  C4: 'Visual checks',
};
const styles = `
*{box-sizing:border-box}body{margin:0 auto;padding:24px clamp(14px,4vw,72px) 64px;max-width:1660px;background:#f5f5f0;color:#162f2d;font:16px/1.5 system-ui,sans-serif}
header{border-bottom:1px solid #c4d1cd;padding-bottom:16px;margin-bottom:22px}
h1,h2{font:normal clamp(28px,3.5vw,52px)/1.15 Georgia,serif;letter-spacing:-.025em;margin:10px 0 14px}h2{font-size:26px}
a{color:#075956;text-underline-offset:3px}nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0 0;font-size:14px}
nav a{padding:7px 0}nav [aria-current]{color:#8d4025;font-weight:700;text-decoration-thickness:2px}
small,figcaption{font-size:13px;color:#45605b}small{letter-spacing:.1em;text-transform:uppercase;font-weight:600}
figure{margin:0}img{width:100%;height:auto;display:block;background:#fff;border:1px solid #c8d2cf}
.row{display:grid;grid-template-columns:minmax(0,3.4fr) minmax(0,1fr);gap:18px}figcaption{margin:6px 0}
details{margin:18px 0;padding-top:12px;border-top:1px solid #c4d1cd}summary{cursor:pointer;padding:8px 0;font-weight:600}
.grid{margin:12px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:20px}
.phone{grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr))}.phone figure{max-width:300px}
@media(max-width:720px){.row{grid-template-columns:1fr}.row figure:last-child{max-width:300px}}
`;

export function gallery(base, destination, summary) {
  const root = external(base),
    out = resolve(destination);
  assert.equal(summary.matrixSha256, digest(join(root, 'matrix.json')));
  assert.equal(summary.cohort, 'pilot-v6');
  assert(summary.finished && !summary.faults && summary.rows.length === 25);
  mkdirSync(out);
  const index = {};
  const page = (task, arm) =>
    task === 'T4' && arm === 'C1' ? 'index.html' : task + '-' + arm + '.html';
  for (const task of Object.keys(names))
    for (const arm of Object.keys(arms)) {
      const id = task + '-' + arm;
      const row = summary.rows.find((r) => r.task === task && r.arm === arm);
      assert(row && Number.isSafeInteger(row.turns));
      const nav = (entries, current, link) =>
        Object.entries(entries)
          .map(
            ([k, label]) =>
              '<a href="' +
              link(k) +
              '"' +
              (k === current ? ' aria-current="page"' : '') +
              '>' +
              k +
              ' · ' +
              label +
              '</a>',
          )
          .join('');
      let html =
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\' file:; style-src \'unsafe-inline\'"><title>' +
        id +
        ' | P6 captures</title><style>' +
        styles +
        '</style><body><header><small>MapBard &nbsp; / &nbsp; Pilot 06 &nbsp; / &nbsp; Private review</small><nav aria-label="Task">' +
        nav(names, task, (k) => page(k, arm)) +
        '</nav><nav aria-label="Condition">' +
        nav(arms, arm, (k) => page(task, k)) +
        '</nav></header><main><h1>' +
        names[task] +
        '</h1><p>' +
        id +
        ' &nbsp;·&nbsp; ' +
        row.turns +
        ' actions &nbsp;·&nbsp; ' +
        (row.build && row.boot && row.offline
          ? 'Passed offline browser checks'
          : 'Did not pass offline browser checks') +
        '</p>';
      index[id] = [];
      if (row.outcomeSha256) {
        const path = join(root, id, 'outcome.json');
        assert.equal(digest(path), row.outcomeSha256);
        const { captures } = json(path);
        assert.equal(captures.length, row.frames);
        const src = join(root, id, 'screens');
        assert.equal(Object.keys(inventory(src)).length, captures.length);
        mkdirSync(join(out, id));
        for (const [i, c] of captures.entries()) {
          const { width, height } = c.viewport;
          assert((width === 1440 && height === 900) || (width === 390 && height === 844));
          assert.equal(c.screen, String(i).padStart(4, '0') + '.png');
          assert.match(c.state, /^(rest|scroll|comparison|popover|chart)$/);
          assert(['file:', 'http:'].includes(c.protocol));
          const from = join(src, c.screen),
            to = join(out, id, c.screen);
          const decoded = PNG.sync.read(readFileSync(from));
          assert.equal(decoded.width, width);
          assert.equal(decoded.height, height);
          copyFileSync(from, to);
          const sha256 = digest(from);
          assert.equal(digest(to), sha256);
          index[id].push({
            frame: c.screen,
            sha256,
            width,
            height,
            state: c.state,
            protocol: c.protocol,
          });
        }
        const figure = (c) => {
          const url = id + '/' + c.screen;
          const caption =
            c.screen.slice(0, 4) +
            ' · ' +
            (c.protocol === 'file:' ? 'File' : 'Local HTTP') +
            ' · ' +
            c.state +
            ' · ' +
            c.viewport.width +
            ' × ' +
            c.viewport.height;
          return (
            '<figure><a href="' +
            url +
            '"><img loading="lazy" alt="' +
            id +
            ' ' +
            caption +
            '" src="' +
            url +
            '"></a><figcaption>' +
            caption +
            '</figcaption></figure>'
          );
        };
        html += '<h2>Opening views</h2><div class="row">';
        for (const w of [1440, 390]) {
          const first = captures.find(
            (c) => c.protocol === 'file:' && c.state === 'rest' && c.viewport.width === w,
          );
          html += first ? figure(first) : '<p>No opening capture at ' + w + ' px.</p>';
        }
        html += '</div>';
        for (const w of [1440, 390]) {
          const group = captures.filter((c) => c.viewport.width === w);
          html +=
            '<details open><summary>' +
            (w === 1440 ? 'Desktop' : 'Phone') +
            ' · ' +
            group.length +
            ' captures</summary><div class="grid ' +
            (w === 390 ? 'phone' : '') +
            '">' +
            group.map(figure).join('') +
            '</div></details>';
        }
      } else html += '<p>No browser captures recorded.</p>';
      html +=
        '<p>Original Chromium captures in recording order. Open a frame for full resolution. Phone views use touch emulation. These engineering checks do not establish factual accuracy or visual quality.</p></main></body></html>';
      writeFileSync(join(out, page(task, arm)), html, { flag: 'wx' });
    }
  save(join(out, 'captures.json'), { matrixSha256: summary.matrixSha256, index });
  return Object.values(index).flat().length;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, out] = process.argv.slice(2);
  const summary = summarize(base, process.env.MAPBARD_ARCHIVES);
  process.stdout.write(String(gallery(base, out, summary)) + ' captures copied\n');
}
