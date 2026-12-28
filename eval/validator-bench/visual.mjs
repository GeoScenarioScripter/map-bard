import { appendFileSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  browserCapture,
  checkVisual,
  launchBrowser,
  writeGoldens,
  compareGoldens,
  VIEWPORTS,
} from 'mapbard';
import { exercise, project } from './projects.mjs';
import process from 'node:process';
import assert from 'node:assert/strict';

const defects = [
  [
    'phone-dialog',
    'VISUAL_OCCLUSION',
    '@media (max-width: 500px){.mb-evidence-popover{transform:translateX(100vw)!important}}',
  ],
  [
    'desktop-dialog',
    'VISUAL_OCCLUSION',
    '@media (min-width: 900px){.mb-evidence-popover{transform:translateY(-100vh)!important}}',
  ],
  [
    'phone-card',
    'VISUAL_OCCLUSION',
    '@media (max-width: 500px){.scene.is-active .scene-card{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;transform:none!important}}',
  ],
  ['hidden-chips', 'VISUAL_RUNTIME', '.mb-evidence-chip{display:none!important}'],
  ['blocked-escape', 'VISUAL_RUNTIME'],
  ['browser-path', 'VISUAL_BROWSER_MISSING'],
  ['browser-directory', 'VISUAL_BROWSER_MISSING'],
];

export async function visual(mapbard) {
  const pairs = [];
  const gallery = () => {
    const input = project('evidence');
    input.manifest.basemap = { provider: 'none' };
    return input;
  };
  // Build and capture with the public CLI. No pre-existing or platform-specific golden.
  let captures, browser;
  const clean = await exercise(gallery(), async (root) => {
    const result = await checkVisual(root, { network: 'offline' }, async (options) => {
      const run = await browserCapture(options);
      const samples = run.report.captures;
      browser = run.browserVersion;
      captures = samples.length;
      const sample = samples.find((s) => s.state === 'evidence' && s.viewport === 'phone');
      assert(sample?.screenshot);
      const manifest = await writeGoldens(root, options.out, samples, {
        mapbard,
        chromium: browser,
        platform: process.platform,
        viewports: VIEWPORTS,
        noise: 0,
      });
      const compare = async () =>
        (await compareGoldens(root, options.out, samples, manifest, new Map([['destinations', 0]])))
          .diagnostics;
      const control = await compare();
      const dest = join(options.out, sample.screenshot);
      const original = join(root, 'goldens', sample.screenshot);
      const other = samples.find(
        (s) => s.viewport === 'phone' && s.state !== 'evidence' && s.screenshot,
      );
      copyFileSync(join(options.out, other.screenshot), dest);
      pairs.push({
        id: 'missing-dialog-image',
        code: 'VISUAL_GOLDEN_MISMATCH',
        clean: control,
        mutant: await compare(),
      });
      copyFileSync(original, dest);
      rmSync(original);
      pairs.push({
        id: 'missing-reference',
        code: 'VISUAL_GOLDEN_MISMATCH',
        clean: control,
        mutant: await compare(),
      });
      copyFileSync(dest, original);
      return run;
    });
    return result.diagnostics;
  });
  for (const [id, code, css] of defects) {
    const mutant = await exercise(gallery(), async (root) => {
      const result = await checkVisual(root, { network: 'offline' }, async (options) => {
        if (code === 'VISUAL_BROWSER_MISSING') {
          const unexpected = await launchBrowser({
            MAPBARD_CHROME_PATH: id === 'browser-directory' ? root : join(root, 'absent-browser'),
          });
          await unexpected.close();
          throw Error('Missing browser unexpectedly launched');
        }
        if (id === 'blocked-escape') {
          appendFileSync(
            join(options.publication, 'compiled-app.js'),
            '\nwindow.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); } }, true);',
          );
          return browserCapture(options);
        }
        const vendor = join(options.publication, 'vendor');
        const stylesheet = readdirSync(vendor).find((file) => file === 'style-evidence.css');
        assert(stylesheet);
        appendFileSync(join(vendor, stylesheet), '\n' + css);
        return browserCapture(options);
      });
      return result.diagnostics;
    });
    pairs.push({ id, code, clean, mutant });
  }
  const { formatVersion } = gallery().manifest;
  return { pairs: pairs.map((p) => ({ ...p, formatVersion })), browser, captures };
}
