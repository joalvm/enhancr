import type { ModelInfo } from '@contracts';
import { describe, expect, it } from 'vitest';
import { modelName, modelTag } from '../../../src/renderer/src/models/model-label';

function modelOf(extra: Partial<ModelInfo>): ModelInfo {
  return {
    id: 'x',
    name: 'UltraSharpV2',
    category: 'upscale',
    use: 'liveAction',
    recommended: true,
    license: 'Custom',
    description: '',
    scale: 4,
    engineReady: false,
    installed: true,
    sizeMb: 1,
    ...extra,
  };
}

describe('what a person calls a model', () => {
  it('is what it is for when the catalog says', () => {
    expect(modelName(modelOf({}))).toBe('For real-life video');
    expect(modelName(modelOf({ use: 'animation' }))).toBe('For anime and drawings');
  });

  it('is its own name when the catalog says nothing', () => {
    expect(modelName(modelOf({ use: null, recommended: false }))).toBe('UltraSharpV2');
  });

  it('carries the model and its scale beside it', () => {
    expect(modelTag(modelOf({}))).toBe('UltraSharpV2 4×');
    expect(modelTag(modelOf({ scale: null }))).toBe('UltraSharpV2');
  });
});
