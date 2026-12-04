import {
  defaultAppSettings,
  type InterpolateStep,
  type ModelCategory,
  type ModelInfo,
  type RestoreStep,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  availableKinds,
  blockOf,
  firstModel,
  moveStep,
  newInterpolate,
  newRestore,
} from '../../../src/renderer/features/workspace/lib/steps';

function modelOf(
  id: string,
  category: ModelCategory,
  scale: number | null,
  installed = true,
  recommended = false,
): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed,
    sizeMb: 1,
  };
}

const CATALOG = [
  modelOf('anime-2x', 'upscale', 2),
  modelOf('anime-4x', 'upscale', 4, false),
  modelOf('rife', 'interpolate', null),
  modelOf('drunet', 'restore', null),
];

const ID = {
  a: '11111111-1111-4111-8111-111111111111',
  b: '22222222-2222-4222-8222-222222222222',
  c: '33333333-3333-4333-8333-333333333333',
};

/** A clean-up step with only the fixes named switched on. */
function cleanup(id: string, ...on: ('denoiseML' | 'sharpen')[]): RestoreStep {
  const base = newRestore('drunet');

  return {
    ...base,
    id,
    denoiseML: { enabled: on.includes('denoiseML'), sigma: 15 },
    sharpen: { enabled: on.includes('sharpen'), strength: 0.4 },
  };
}

describe('what stops a chain from being queued', () => {
  it('asks for a video before anything else', () => {
    expect(blockOf([], [], false)).toBe('needsVideo');
    expect(blockOf([cleanup(ID.a, 'denoiseML')], [], false)).toBe('needsVideo');
  });

  it('asks for at least one enhancement', () => {
    expect(blockOf([], [], true)).toBe('needsStep');
  });

  it('refuses a clean-up step that would do nothing', () => {
    expect(blockOf([cleanup(ID.a)], [], true)).toBe('needsFix');
    expect(blockOf([cleanup(ID.a, 'denoiseML'), cleanup(ID.b)], [], true)).toBe('needsFix');
  });

  it('asks for at least one step switched on, and leaves out those that are off', () => {
    expect(blockOf([cleanup(ID.a, 'denoiseML')], [ID.a], true)).toBe('needsOn');
    expect(blockOf([cleanup(ID.a, 'denoiseML'), cleanup(ID.b)], [ID.b], true)).toBeNull();
  });

  it('lets a chain through once every step has work in it', () => {
    const smooth = {
      ...newInterpolate('rife', defaultAppSettings),
      id: ID.b,
    } satisfies InterpolateStep;

    expect(blockOf([cleanup(ID.a, 'sharpen'), smooth], [], true)).toBeNull();
  });
});

describe('the model a new enhancement starts with', () => {
  it('is the first recommended one that is installed', () => {
    const best = modelOf('best', 'upscale', 4, true, true);
    const missing = modelOf('missing-best', 'upscale', 4, false, true);

    expect(firstModel([modelOf('old-2x', 'upscale', 2), best, missing], 'upscale')?.id).toBe(
      'best',
    );
  });

  it('prefers one that is installed and says its scale', () => {
    expect(firstModel(CATALOG, 'upscale')?.id).toBe('anime-2x');
  });

  it('takes any installed one when none says its scale', () => {
    expect(firstModel(CATALOG, 'interpolate')?.id).toBe('rife');
  });

  it('falls back to the first listed when none is installed', () => {
    expect(firstModel([modelOf('gone', 'upscale', 2, false)], 'upscale')?.id).toBe('gone');
  });

  it('is nothing without a catalog, or without a model of the kind', () => {
    expect(firstModel(null, 'upscale')).toBeUndefined();
    expect(firstModel(CATALOG, 'restore')?.id).toBe('drunet');
  });

  it('offers only the kinds that have a model', () => {
    expect(availableKinds(CATALOG)).toEqual(['restore', 'upscale', 'interpolate']);
    expect(availableKinds([modelOf('rife', 'interpolate', null)])).toEqual(['interpolate']);
    expect(availableKinds(null)).toEqual([]);
  });
});

describe('moving an enhancement along the chain', () => {
  const chain = [cleanup(ID.a, 'denoiseML'), cleanup(ID.b, 'sharpen'), cleanup(ID.c)];

  it('swaps it with its neighbour', () => {
    expect(moveStep(chain, ID.b, -1).map((step) => step.id)).toEqual([ID.b, ID.a, ID.c]);
    expect(moveStep(chain, ID.b, 1).map((step) => step.id)).toEqual([ID.a, ID.c, ID.b]);
  });

  it('leaves the chain as it was at either end', () => {
    expect(moveStep(chain, ID.a, -1).map((step) => step.id)).toEqual([ID.a, ID.b, ID.c]);
    expect(moveStep(chain, ID.c, 1).map((step) => step.id)).toEqual([ID.a, ID.b, ID.c]);
  });

  it('leaves the chain as it was for a step that is not in it', () => {
    expect(moveStep(chain, 'missing', 1).map((step) => step.id)).toEqual([ID.a, ID.b, ID.c]);
  });
});
