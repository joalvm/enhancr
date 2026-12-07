import type { Framing } from './project.js';

type Size = { width: number; height: number };
type Rect = { left: number; top: number; width: number; height: number };

/**
 * Where a clip lands on the canvas, in its pixels: fitted inside it, zoomed about its centre and
 * moved from there by a share of the canvas. The same account runs in Python (`render/timeline.py`),
 * so what the stage shows is what the export writes.
 */
export function framed(framing: Framing, clip: Size, canvas: Size): Rect {
  const fit = Math.min(canvas.width / clip.width, canvas.height / clip.height);
  const width = clip.width * fit * framing.zoom;
  const height = clip.height * fit * framing.zoom;

  return {
    left: (canvas.width - width) / 2 + framing.x * canvas.width,
    top: (canvas.height - height) / 2 + framing.y * canvas.height,
    width,
    height,
  };
}

/** The whole canvas pixels the clip paints: a pixel counts as soon as the clip touches it. */
export function visibleRect(rect: Rect, canvas: Size): Rect {
  const left = Math.max(0, Math.floor(rect.left));
  const top = Math.max(0, Math.floor(rect.top));
  const right = Math.min(canvas.width, Math.ceil(rect.left + rect.width));
  const bottom = Math.min(canvas.height, Math.ceil(rect.top + rect.height));

  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
