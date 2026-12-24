import { zodToJsonSchema } from 'zod-to-json-schema';
import { ProjectV2Schema, StoryV2Schema } from './format-v2.js';
import { ProjectV3Schema, StoryV3Schema } from './format-v3.js';

/** Preserve the format 0.2 editor contract for existing callers. */
type Format = '0.2.0' | '0.3.0';
export function projectJsonSchema(version: Format = '0.2.0'): object {
  return zodToJsonSchema(version === '0.3.0' ? ProjectV3Schema : ProjectV2Schema, {
    name: 'mapbard.json',
    target: 'jsonSchema7',
  });
}

export function storyJsonSchema(version: Format = '0.2.0'): object {
  return zodToJsonSchema(version === '0.3.0' ? StoryV3Schema : StoryV2Schema, {
    name: 'story.json',
    target: 'jsonSchema7',
  });
}
