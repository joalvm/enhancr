import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const STYLES_DIR = resolve(import.meta.dirname, '../../src/styles');

type ThemeId = 'light' | 'dark' | 'light-contrast' | 'dark-contrast';
type TokenMap = Record<string, string>;

function readCss(name: string): string {
  return readFileSync(resolve(STYLES_DIR, name), 'utf8');
}

function parseBlock(css: string, selectorMatch: RegExp): TokenMap {
  const map: TokenMap = {};
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blockRe = /([^{}@]+)\{([^{}]+)\}/g;
  for (const match of cleaned.matchAll(blockRe)) {
    const selector = match[1]?.trim() ?? '';
    const body = match[2] ?? '';
    if (!selectorMatch.test(selector)) {
      continue;
    }
    for (const decl of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
      const key = decl[1]?.trim();
      const val = decl[2]?.trim();
      if (key && val) {
        map[key] = val;
      }
    }
  }
  return map;
}

function resolveThemeTokens(theme: ThemeId): TokenMap {
  const primitives = parseBlock(readCss('primitives.css'), /:root/);
  const light = parseBlock(readCss('semantic.css'), /\[data-theme="light"\]/);
  const dark = parseBlock(readCss('semantic-dark.css'), /\[data-theme="dark"\]/);
  const contrastCss = readCss('semantic-contrast.css');

  const base: TokenMap = {
    ...primitives,
    ...(theme.startsWith('dark') ? dark : light),
  };

  if (theme === 'light-contrast') {
    Object.assign(base, parseBlock(contrastCss, /\[data-theme="light-contrast"\]/));
  } else if (theme === 'dark-contrast') {
    Object.assign(base, parseBlock(contrastCss, /\[data-theme="dark-contrast"\]/));
  }

  const resolved: TokenMap = {};
  for (const key of Object.keys(base)) {
    let val = base[key] ?? '';
    for (let depth = 0; depth < 8; depth += 1) {
      const ref = /^var\((--[a-z0-9-]+)\)$/i.exec(val);
      if (!ref?.[1]) {
        break;
      }
      val = base[ref[1]] ?? val;
    }
    resolved[key] = val;
  }
  return resolved;
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) {
    throw new Error(`Expected 6-digit hex color, received "${hex}"`);
  }
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = luminance(hexToRgb(fgHex));
  const l2 = luminance(hexToRgb(bgHex));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** A color that lets the backdrop through, as it reads over white: the lightest a label can sit on. */
function overWhite(color: string): string {
  const rgba = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(color);

  if (!rgba) {
    return color;
  }

  const alpha = Number(rgba[4]);
  const mixed = [rgba[1], rgba[2], rgba[3]].map((channel) =>
    Math.round((Number(channel) ?? 0) * alpha + 255 * (1 - alpha)),
  );

  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** `bg` is a token, or a color already resolved: the label pill as it reads over a white frame. */
function expectContrast(tokens: TokenMap, fg: string, bg: string, min: number): void {
  const fgColor = tokens[fg];
  const bgColor = tokens[bg] ?? bg;
  expect(fgColor, `missing token ${fg}`).toBeDefined();
  expect(bgColor, `missing token ${bg}`).toBeDefined();
  const ratio = contrastRatio(fgColor ?? '#000000', bgColor);
  expect(
    ratio,
    `${fg} (${fgColor}) on ${bg} (${bgColor}) = ${ratio.toFixed(2)}:1 < ${min}:1`,
  ).toBeGreaterThanOrEqual(min);
}

/** The label written on the picture keeps its own colors: the pill is one dark glass in every theme. */
function expectLabelContrast(tokens: TokenMap, min: number): void {
  expect(tokens['--label']).toBe('rgba(10, 11, 13, 0.78)');

  const pill = overWhite(tokens['--label'] ?? '');
  expectContrast(tokens, '--label-foreground', pill, min);
  expectContrast(tokens, '--label-muted', pill, min);
}

describe('theme contrast guarantees (WCAG AA standard, AAA high-contrast)', () => {
  const standardThemes: ThemeId[] = ['light', 'dark'];
  const contrastThemes: ThemeId[] = ['light-contrast', 'dark-contrast'];

  for (const theme of standardThemes) {
    it(`${theme} meets WCAG AA on text, accents, status and interactive borders`, () => {
      const t = resolveThemeTokens(theme);

      // Text on primary surface and raised group surface
      for (const bg of ['--surface', '--surface-raised', '--canvas']) {
        expectContrast(t, '--text-primary', bg, 7);
        expectContrast(t, '--text-secondary', bg, 4.5);
        expectContrast(t, '--text-muted', bg, 4.5);
      }

      // Faint text still readable on primary panel and canvas
      expectContrast(t, '--text-faint', '--surface', 4.5);

      // Solid accent button and link accent
      expectContrast(t, '--accent-foreground', '--accent-solid', 4.5);
      expectContrast(t, '--accent', '--surface', 4.5);
      expectContrast(t, '--accent', '--surface-raised', 4.5);

      // Status text on panel surface
      expectContrast(t, '--success', '--surface', 4.5);
      expectContrast(t, '--warning', '--surface', 4.5);
      expectContrast(t, '--danger', '--surface', 4.5);

      // Interactive control border & focus ring (UI components >= 3:1)
      expectContrast(t, '--border-control', '--surface', 3);
      expectContrast(t, '--focus-ring', '--surface', 3);

      // The label on the picture over a white frame, the worst case for its text
      expectLabelContrast(t, 4.5);

      // Video stage is pure black in every theme
      expect(t['--stage']).toBe('#000000');
    });
  }

  for (const theme of contrastThemes) {
    it(`${theme} meets WCAG AAA (7:1 text, 4.5:1 borders/focus) and 2px focus ring`, () => {
      const t = resolveThemeTokens(theme);

      for (const bg of ['--surface', '--surface-raised', '--canvas']) {
        expectContrast(t, '--text-primary', bg, 7);
        expectContrast(t, '--text-secondary', bg, 7);
        expectContrast(t, '--text-muted', bg, 7);
        expectContrast(t, '--text-faint', bg, 7);
      }

      expectContrast(t, '--accent-foreground', '--accent-solid', 7);
      expectContrast(t, '--accent', '--surface', 7);
      expectContrast(t, '--success', '--surface', 7);
      expectContrast(t, '--warning', '--surface', 7);
      expectContrast(t, '--danger', '--surface', 7);

      expectContrast(t, '--border-control', '--surface', 4.5);
      expectContrast(t, '--focus-ring', '--surface', 4.5);
      expectLabelContrast(t, 7);
      expect(t['--focus-ring-width']).toBe('2px');
      expect(t['--stage']).toBe('#000000');
    });
  }
});
