import type { ModelInfo } from '@contracts';
import { createI18n } from '@i18n';
import { describe, expect, it } from 'vitest';
import { modelOptions } from '../../../src/renderer/features/workspace/lib/models';

const i18n = createI18n('en');

function modelOf(id: string, extra: Partial<ModelInfo>): ModelInfo {
  return {
    id,
    name: id,
    category: 'upscale',
    use: null,
    recommended: false,
    license: 'Custom',
    description: '',
    scale: 2,
    engineReady: false,
    installed: true,
    sizeMb: 1,
    ...extra,
  };
}

const BEST = modelOf('best', {
  name: 'UltraSharpV2',
  use: 'liveAction',
  recommended: true,
  scale: 4,
});
const OLD = modelOf('up2x-latest-no-denoise', {});
const CATALOG = [BEST, OLD];

describe('the models an enhancement can choose from', () => {
  it('names a recommended model by what it is for, with the model beside it', () => {
    expect(modelOptions(CATALOG, 'upscale', 'best')[0]).toEqual({
      value: 'best',
      label: i18n.t('models:uses.liveAction'),
      tag: 'UltraSharpV2 4×',
    });
  });

  it('keeps the rest apart under their own title, by their file name', () => {
    expect(modelOptions(CATALOG, 'upscale', 'best').slice(1)).toEqual([
      { heading: i18n.t('models:others') },
      { value: 'up2x-latest-no-denoise', label: 'up2x-latest-no-denoise' },
    ]);
  });

  it('adds no title when there is nothing beside the recommended ones', () => {
    expect(modelOptions([BEST], 'upscale', 'best')).toHaveLength(1);
  });

  it('always offers the model an enhancement already uses, said to be missing', () => {
    const options = modelOptions(CATALOG, 'upscale', 'gone');

    expect(options[0]).toEqual({
      value: 'gone',
      label: `gone — ${i18n.t('common:notInstalled')}`,
    });
    expect(options).toHaveLength(4);
  });

  it('lets each model say what it does to this video', () => {
    const options = modelOptions(CATALOG, 'upscale', 'best', (model) => model.name);

    expect(options[0]).toMatchObject({ hint: 'UltraSharpV2' });
    expect(options[2]).toMatchObject({ hint: 'up2x-latest-no-denoise' });
  });

  it('lists only the kind asked for, and nothing without a catalog', () => {
    const rife = modelOf('rife', { category: 'interpolate', use: 'anyVideo', recommended: true });
    const names = (options: ReturnType<typeof modelOptions>) =>
      options.map((option) => ('value' in option ? option.value : option.heading));

    expect(names(modelOptions([BEST, rife, OLD], 'upscale', 'best'))).toEqual([
      'best',
      i18n.t('models:others'),
      'up2x-latest-no-denoise',
    ]);
    expect(names(modelOptions([BEST, rife], 'interpolate', 'rife'))).toEqual(['rife']);
    expect(modelOptions(null, 'upscale', '')).toEqual([]);
  });
});
