import { describe, expect, it } from 'vitest';
import { budgetDiagnostics, SIZE_BUDGETS, sizeKind, sizeReport } from './budgets.js';

const KB = 1024;

describe('size budgets', () => {
  it.each([-1, 0, 1])(
    'counts both optional features with a %d byte offset from tier and combined limits',
    (delta) => {
      for (const names of [
        ['compare', 'charts'],
        ['charts', 'compare'],
      ]) {
        const file = (path: string, gzipBytes: number) => ({
          path,
          gzipBytes,
          bytes: 2 * gzipBytes,
        });
        const report = sizeReport([
          file('player.js', 450 * KB),
          file(`vendor/tier-${names[0]}.js`, 350 * KB),
          file(`vendor\\tier-${names[1]}.js`, 400 * KB + delta),
        ]);
        expect(report.budgets.core.ok).toBe(true);
        expect(report.budgets.allTiers).toEqual({
          gzipBytes: 1200 * KB + delta,
          limit: 1200 * KB,
          ok: delta <= 0,
        });
        expect(report.budgets.tiers).toHaveLength(2);
        expect(report.budgets.tiers.filter((tier) => !tier.ok)).toHaveLength(delta > 0 ? 1 : 0);
        const diagnostics = budgetDiagnostics(report);
        expect(diagnostics).toHaveLength(delta > 0 ? 2 : 0);
        for (const diagnostic of diagnostics) expect(diagnostic.message).toContain('by 1 byte.');
      }
    },
  );
  it('classifies publication files', () => {
    expect(sizeKind('vendor/maplibre-gl.js')).toBe('core');
    expect(sizeKind('vendor/maplibre-gl-worker.js')).toBe('core');
    expect(sizeKind('player.js')).toBe('core');
    expect(sizeKind('compiled-app.js')).toBe('core');
    expect(sizeKind('tier-deck.js')).toBe('tier');
    expect(sizeKind('vendor\\tier-three.js')).toBe('tier');
    expect(sizeKind('compiled-data.js')).toBe('data');
    expect(sizeKind('media/abc.jpg')).toBe('media');
    expect(sizeKind('fonts/inter.woff2')).toBe('font');
    expect(sizeKind('style.css')).toBe('style');
    expect(sizeKind('index.html')).toBe('other');
  });

  it('sums by kind and compares core and all tiers with the budgets', () => {
    const report = sizeReport([
      { path: 'vendor/maplibre-gl.js', bytes: 974 * KB, gzipBytes: 252 * KB },
      { path: 'vendor/maplibre-gl-worker.js', bytes: 470 * KB, gzipBytes: 132 * KB },
      { path: 'player.js', bytes: 78 * KB, gzipBytes: 20 * KB },
      { path: 'compiled-app.js', bytes: 9 * KB, gzipBytes: 3 * KB },
      { path: 'compiled-data.js', bytes: 530 * KB, gzipBytes: 90 * KB },
      { path: 'media/a.jpg', bytes: 777 * KB, gzipBytes: 770 * KB },
    ]);
    expect(report.totals.core).toEqual({ bytes: 1531 * KB, gzipBytes: 407 * KB });
    expect(report.totals.data.gzipBytes).toBe(90 * KB);
    expect(report.totals.media.bytes).toBe(777 * KB);
    expect(report.budgets.core).toEqual({ gzipBytes: 407 * KB, limit: 450 * KB, ok: true });
    expect(report.budgets.allTiers).toEqual({ gzipBytes: 407 * KB, limit: 1200 * KB, ok: true });
    expect(report.files[0]!.path).toBe('compiled-app.js');
    expect(budgetDiagnostics(report)).toEqual([]);
  });

  it('warns for each budget a story goes over, never errors', () => {
    const report = sizeReport([
      { path: 'vendor/maplibre-gl.js', bytes: 1, gzipBytes: SIZE_BUDGETS.coreGzip + KB },
      { path: 'tier-deck.js', bytes: 1, gzipBytes: SIZE_BUDGETS.allTiersGzip },
    ]);
    expect(report.budgets.core.ok).toBe(false);
    expect(report.budgets.allTiers.gzipBytes).toBe(
      SIZE_BUDGETS.coreGzip + KB + SIZE_BUDGETS.allTiersGzip,
    );
    const diagnostics = budgetDiagnostics(report);
    expect(diagnostics.map((entry) => [entry.code, entry.severity])).toEqual([
      ['BUDGET_EXCEEDED', 'warning'],
      ['BUDGET_EXCEEDED', 'warning'],
      ['BUDGET_EXCEEDED', 'warning'],
    ]);
    expect(diagnostics[0]!.message).toBe(
      'Core JavaScript is 451.0 KB gzip, over the 450.0 KB budget by 1.0 KB.',
    );
    expect(diagnostics[2]!.message).toBe(
      'Tier tier-deck.js JavaScript is 1200.0 KB gzip, over the 400.0 KB budget by 800.0 KB.',
    );
  });

  it('warns when one tier is over its own 400 KB budget, even with room in the total', () => {
    const report = sizeReport([
      { path: 'player.js', bytes: 1, gzipBytes: 10 * KB },
      { path: 'vendor/tier-deck.js', bytes: 1, gzipBytes: 401 * KB },
    ]);
    expect(report.budgets.allTiers.ok).toBe(true);
    expect(report.budgets.tiers).toEqual([
      { path: 'vendor/tier-deck.js', gzipBytes: 401 * KB, limit: 400 * KB, ok: false },
    ]);
    expect(budgetDiagnostics(report)).toEqual([
      expect.objectContaining({
        code: 'BUDGET_EXCEEDED',
        message:
          'Tier vendor/tier-deck.js JavaScript is 401.0 KB gzip, over the 400.0 KB budget by 1.0 KB.',
      }),
    ]);
  });

  it.each(['vendor/tier-evidence.js', 'vendor\\tier-evidence.js', 'tier-evidence.js'])(
    'caps %s at 15 KiB gzip without charging core JS',
    (path) => {
      for (const gzipBytes of [15359, 15360, 15361]) {
        const report = sizeReport([
          { path, gzipBytes, bytes: gzipBytes * 2 },
          { path: 'vendor/style-evidence.css', bytes: 600, gzipBytes: 250 },
        ]);
        expect(report.budgets.core.gzipBytes).toBe(0);
        expect(report.budgets.allTiers.gzipBytes).toBe(gzipBytes);
        expect(report.budgets.tiers).toEqual([
          { path, gzipBytes, limit: 15360, ok: gzipBytes <= 15360 },
        ]);
        expect(budgetDiagnostics(report).map((d) => d.code)).toEqual(
          gzipBytes > 15360 ? ['BUDGET_EXCEEDED'] : [],
        );
      }
    },
  );

  it('charges model bytes as data and gives the three tier its own default budget', () => {
    for (const path of ['vendor/tier-three.js', 'vendor\\tier-three.js', 'tier-three.js']) {
      for (const gzipBytes of [204800, 204801]) {
        const file = { path, gzipBytes, bytes: gzipBytes * 2 };
        const report = sizeReport([
          file,
          { path: 'compiled-models.js', bytes: 800, gzipBytes: 400 },
        ]);
        expect(report.totals.data).toEqual({ bytes: 800, gzipBytes: 400 });
        expect(report.budgets.tiers).toEqual([
          { path, gzipBytes, limit: 204800, ok: gzipBytes === 204800 },
        ]);
        expect(budgetDiagnostics(report)).toHaveLength(gzipBytes === 204800 ? 0 : 1);
        expect(
          sizeReport([file], { coreGzip: 1, allTiersGzip: 500000, tierGzip: 220000 }).budgets
            .tiers[0]!.limit,
        ).toBe(220000);
      }
    }
  });

  it('counts the budget limit itself as within budget', () => {
    const report = sizeReport([{ path: 'player.js', bytes: 1, gzipBytes: SIZE_BUDGETS.coreGzip }]);
    expect(report.budgets.core.ok).toBe(true);
  });
});
