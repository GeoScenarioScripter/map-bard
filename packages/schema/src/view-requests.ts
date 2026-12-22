import type { Compiled } from './compiled.js';
import type { GeoNarrative } from './geo-narrative.js';
import type { Diagnostic } from './diagnostics.js';

/** Both the compiler and direct publication API must refuse unregistered views. */
export function pendingViewDiagnostics(story: GeoNarrative | Compiled): Diagnostic[] {
  const compiled = 'compiledVersion' in story;
  const diagnostics: Diagnostic[] = [];
  const layout = compiled ? story.layout.template : story.layout;
  function pending(name: string, path: Diagnostic['path'], remedy: string, sceneId?: string) {
    diagnostics.push({
      code: 'CAPABILITY_UNSUPPORTED',
      severity: 'error',
      artifact: compiled ? 'compiled' : sceneId ? 'narrative' : 'project',
      path,
      ids: sceneId ? { sceneId } : {},
      message: name + ' is not yet available for publication.',
      remedy,
    });
  }
  if (layout === 'split' || layout === 'chapter')
    pending(
      'layout.' + layout,
      ['layout'],
      'Use sidecar, overlay-cards or full-bleed and remove chapter markers.',
    );
  story.scenes.forEach((scene, i) => {
    if (scene.comparison)
      pending(
        'comparison.' + scene.comparison.mode,
        ['scenes', i, 'comparison'],
        'Remove comparison or use separate scenes with a shared scale.',
        scene.id,
      );
    if (scene.chart)
      pending(
        'chart.' + scene.chart.kind,
        ['scenes', i, 'chart'],
        'Remove the chart and retain the labelled map layers.',
        scene.id,
      );
  });
  return diagnostics;
}
