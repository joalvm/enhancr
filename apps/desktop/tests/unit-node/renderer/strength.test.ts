import { describe, expect, it } from 'vitest';
import { onScale, strengthOf } from '../../../src/renderer/features/workspace/lib/strength';

describe('the strength slider', () => {
  it('covers the everyday range of a setting', () => {
    expect(strengthOf('denoise')).toEqual({ min: 1, max: 40, step: 1 });
    expect(strengthOf('sharpen')).toEqual({ min: 0, max: 1, step: 0.05 });
    expect(strengthOf('grain')).toEqual({ min: 0, max: 20, step: 1 });
  });

  it('shows a value set beyond its range, from the advanced settings, at the nearest end', () => {
    expect(onScale(60, strengthOf('denoise'))).toBe(40);
    expect(onScale(0, strengthOf('denoise'))).toBe(1);
  });

  it('shows a value inside its range as it is', () => {
    expect(onScale(0.4, strengthOf('sharpen'))).toBe(0.4);
  });
});
