import type { Compiled, Diagnostic, ValidatedProject } from '@mapbard/schema';
import { critique, type CriticFeature } from '@mapbard/knowledge';
import { sourceFeatures } from './data.js';

/** Run the static critic on resolved reader strings and source measurements. */
export function critiqueProject(project: ValidatedProject, compiled: Compiled): Diagnostic[] {
  const features = Object.create(null) as Record<string, CriticFeature[]>;
  for (const resource of project.project.resources.data) {
    if (resource.kind !== 'geojson') continue;
    // Data problems were already reported by the compiler.
    features[resource.id] = sourceFeatures(project, resource, []);
  }
  const input = { compiled, features, project };
  return critique(input);
}
