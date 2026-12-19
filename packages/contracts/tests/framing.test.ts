import { describe, expect, it } from 'vitest';
import { framed, visibleRect } from '../src/framing.js';
import cases from './fixtures/timeline-cases.json' with { type: 'json' };

describe('framed', () => {
  it('fits the clip inside the canvas, zooms it and moves it, where the fixed cases say', () => {
    for (const { name, framing, clip, canvas, rect } of cases.framing) {
      expect(framed(framing, clip, canvas), name).toEqual(rect);
    }
  });
});

describe('visibleRect', () => {
  it('keeps the whole canvas pixels the clip paints, where the fixed cases say', () => {
    for (const { name, framing, clip, canvas, visible } of cases.framing) {
      expect(visibleRect(framed(framing, clip, canvas), canvas), name).toEqual(visible);
    }
  });
});
