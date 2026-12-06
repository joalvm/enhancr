import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const STYLES_DIR = resolve(import.meta.dirname, '../../src/styles');

type Declarations = Record<string, string>;

function readCss(name: string): string {
  return readFileSync(resolve(STYLES_DIR, name), 'utf8');
}

/** What one rule says, declaration by declaration, comments removed. */
function rule(css: string, selector: string): Declarations {
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const start = cleaned.indexOf(`${selector} {`);
  const open = start < 0 ? -1 : cleaned.indexOf('{', start);

  if (open < 0) {
    return {};
  }

  const declarations: Declarations = {};

  for (const line of cleaned.slice(open + 1, cleaned.indexOf('}', open)).split(';')) {
    const colon = line.indexOf(':');

    if (colon > 0) {
      declarations[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }

  return declarations;
}

describe('the popup list', () => {
  it('never leaves the window, whatever edge its trigger sits against', () => {
    const popup = rule(readCss('index.css'), '.popup');

    // As wide as its trigger, and never under 200 px.
    expect(popup.width).toBe('max(200px, anchor-size(width))');

    // Tied to the trigger's left edge, but held a margin away from the window's right edge — the
    // whole width of the list is spared — and as far from its left edge: a trigger at the far
    // right, like the presets of the inspector's header, would else push the list out.
    const left = /^max\((\d+px), min\(anchor\(left\), calc\(100% - (.+) - (\d+px)\)\)\)$/.exec(
      popup.left ?? '',
    );

    expect(left, 'the left the list is given').not.toBeNull();
    expect(left?.[2], 'what the right edge spares').toBe(popup.width);
    expect(left?.[3], 'the margin at the right edge').toBe('8px');
    expect(left?.[1], 'the margin at the left edge').toBe(left?.[3]);
  });
});
