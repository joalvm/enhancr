import {
  defaultAppSettings,
  type ModelInfo,
  type RestoreStep,
  type SharpenStep,
  type UpscaleStep,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  isOptionKind,
  optionOf,
  patchOption,
  placeOption,
  slotOf,
  toggleOption,
} from '../../../src/renderer/features/workspace/lib/option-list';
import {
  newSharpen,
  newTemporal,
  newUpscale,
} from '../../../src/renderer/features/workspace/lib/steps';

function model(id: string, category: ModelInfo['category'], scale: number | null): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

const CATALOG = [model('live-2x', 'upscale', 2)];

const BEFORE = { width: 854, height: 480, fps: 24, frames: 1422 };

const SEED = { catalog: CATALOG, settings: defaultAppSettings, before: BEFORE };

const NO_MODEL = { catalog: null, settings: defaultAppSettings, before: BEFORE };

/** Two ids fixed, so assertions can name them. */
const IDS = {
  upscale: '11111111-1111-4111-8111-111111111111',
  sharpen: '22222222-2222-4222-8222-222222222222',
};

function upscale(): UpscaleStep {
  return { ...newUpscale('live-2x', defaultAppSettings, 1080), id: IDS.upscale };
}

function sharpen(): SharpenStep {
  return { ...newSharpen(), id: IDS.sharpen };
}

describe('the option of one kind in the list', () => {
  it('is the step of that kind, and nothing for a kind that is off', () => {
    const steps = [upscale(), sharpen()];

    expect(optionOf(steps, 'sharpen')?.id).toBe(IDS.sharpen);
    expect(optionOf(steps, 'deband')).toBeUndefined();
  });
});

describe('placing an option in the list', () => {
  it('puts a new option in the order the video goes through the options', () => {
    const steps = placeOption([sharpen()], 'temporal', newTemporal());

    expect(steps.map((step) => step.kind)).toEqual(['temporal', 'sharpen']);
  });

  it('replaces the option in its order slot, wherever it stood', () => {
    const replaced = { ...sharpen(), strength: 0.8 };

    const steps = placeOption([upscale(), sharpen()], 'sharpen', replaced);

    expect(steps.map((step) => step.id)).toEqual([IDS.upscale, IDS.sharpen]);
    expect(optionOf(steps, 'sharpen')).toMatchObject({ strength: 0.8 });
  });

  it('takes the option out for null and keeps the rest in order', () => {
    const steps = placeOption([sharpen(), upscale()], 'sharpen', null);

    expect(steps.map((step) => step.kind)).toEqual(['upscale']);
  });

  it('orders the rest it leaves, whatever order they came in', () => {
    const steps = placeOption([sharpen(), upscale(), newTemporal()], 'upscale', null);

    expect(steps.map((step) => step.kind)).toEqual(['temporal', 'sharpen']);
  });

  it('leaves out a step of a kind the list does not show', () => {
    const legacy: RestoreStep = {
      id: IDS.sharpen,
      kind: 'restore',
      model: 'drunet',
      numStreams: 4,
      deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
      temporal: { enabled: false, thsad: 400, blockSize: 16 },
      denoiseML: { enabled: true, sigma: 15 },
      spatial: { enabled: false, sigma: 2, blockSize: 16 },
      sharpen: { enabled: false, strength: 0.4 },
      grain: { enabled: false, strength: 4, seed: 1 },
    };

    const steps = placeOption([legacy, upscale()], 'temporal', newTemporal());

    expect(steps.map((step) => step.kind)).toEqual(['temporal', 'upscale']);
  });
});

describe('where an option sits in the list', () => {
  it('is where its step is while it is on', () => {
    expect(slotOf([upscale(), sharpen()], 'sharpen')).toBe(1);
  });

  it('is ahead of the first option that follows it while it is off', () => {
    const steps = [upscale(), sharpen()];

    expect(slotOf(steps, 'temporal')).toBe(0);
    expect(slotOf(steps, 'spatial')).toBe(0);
    expect(slotOf(steps, 'grain')).toBe(2);
  });

  it('is the end of a list that has nothing after it', () => {
    expect(slotOf([], 'deband')).toBe(0);
  });
});

describe('turning an option on', () => {
  it('builds its step with the starting values and puts it in order', () => {
    const steps = toggleOption([sharpen()], 'upscale', true, SEED);

    expect(steps.map((step) => step.kind)).toEqual(['upscale', 'sharpen']);
    expect(optionOf(steps, 'upscale')).toMatchObject({ model: 'live-2x', size: 1080 });
  });

  it('turns it off by taking it out, and leaves the rest as they were', () => {
    const steps = toggleOption([upscale(), sharpen()], 'upscale', false, SEED);

    expect(steps.map((step) => step.kind)).toEqual(['sharpen']);
  });

  it('does nothing when it is already in the state asked for', () => {
    const steps = [upscale(), sharpen()];

    expect(toggleOption(steps, 'upscale', true, SEED)).toBe(steps);
    expect(toggleOption(steps, 'deband', false, SEED)).toBe(steps);
  });

  it('leaves the option off when no model can run it', () => {
    const steps = toggleOption([sharpen()], 'upscale', true, NO_MODEL);

    expect(steps.map((step) => step.kind)).toEqual(['sharpen']);
  });
});

describe('changing one option', () => {
  it('changes the option of that kind and keeps its place', () => {
    const steps = patchOption([upscale(), sharpen()], 'sharpen', (step) => ({
      ...step,
      strength: 0.9,
    }));

    expect(optionOf(steps, 'sharpen')).toMatchObject({ strength: 0.9 });
    expect(steps.map((step) => step.id)).toEqual([IDS.upscale, IDS.sharpen]);
  });

  it('is the same list while the option is off', () => {
    const steps = [upscale()];

    expect(patchOption(steps, 'sharpen', (step) => step)).toBe(steps);
  });
});

describe('whether a step kind is one of the eight options', () => {
  it('says yes for the eight, and no for the legacy clean-up', () => {
    for (const kind of [
      'deband',
      'temporal',
      'denoise',
      'spatial',
      'upscale',
      'sharpen',
      'grain',
      'interpolate',
    ] as const) {
      expect(isOptionKind(kind)).toBe(true);
    }

    expect(isOptionKind('restore')).toBe(false);
  });
});
