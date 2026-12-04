import { describe, expect, it } from 'vitest';
import { createI18n } from '../src/create-i18n';
import {
  formatClock,
  formatDuration,
  formatFrameRate,
  formatGigabytes,
  formatInteger,
  formatPercent,
  formatSpeed,
} from '../src/format';
import { resolveLanguage } from '../src/resolve-language';
import { NAMESPACES, resources } from '../src/resources';

function leafEntries(node: unknown, prefix = ''): [string, string][] {
  if (typeof node === 'string') {
    return [[prefix, node]];
  }
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(node)) {
    const key = prefix === '' ? k : `${prefix}.${k}`;
    out.push(...leafEntries(v, key));
  }
  return out;
}

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1] ?? '').sort();
}

describe('i18n key & placeholder parity across en and es', () => {
  for (const ns of NAMESPACES) {
    it(`namespace "${ns}" has identical keys and interpolation placeholders in en and es`, () => {
      const enLeaves = Object.fromEntries(leafEntries(resources.en[ns]));
      const esLeaves = Object.fromEntries(leafEntries(resources.es[ns]));

      expect(Object.keys(esLeaves).sort()).toEqual(Object.keys(enLeaves).sort());

      for (const [key, enText] of Object.entries(enLeaves)) {
        const esText = esLeaves[key] ?? '';
        expect(esText.trim().length, `empty es value for ${ns}:${key}`).toBeGreaterThan(0);
        expect(placeholdersOf(esText), `placeholder mismatch at ${ns}:${key}`).toEqual(
          placeholdersOf(enText),
        );
      }
    });
  }
});

describe('createI18n', () => {
  it('translates synchronously in both English and Spanish with pluralization & interpolation', () => {
    const en = createI18n('en');
    const es = createI18n('es');

    expect(en.t('workspace:chain.count', { count: 1 })).toBe('1 step');
    expect(en.t('workspace:chain.count', { count: 3 })).toBe('3 steps');
    expect(es.t('workspace:chain.count', { count: 1 })).toBe('1 paso');
    expect(es.t('workspace:chain.count', { count: 3 })).toBe('3 pasos');
    expect(es.t('errors:pipeline-failed')).toContain('video');
  });
});

describe('resolveLanguage', () => {
  it('resolves explicit overrides and system locales', () => {
    expect(resolveLanguage('es', 'en-US')).toBe('es');
    expect(resolveLanguage('en', 'es-ES')).toBe('en');
    expect(resolveLanguage('system', 'es-AR')).toBe('es');
    expect(resolveLanguage('system', 'de-DE')).toBe('en');
    expect(resolveLanguage('system', undefined)).toBe('en');
  });
});

describe('Intl formatters', () => {
  it('formats numbers, frame rates, sizes and clocks by locale', () => {
    expect(formatInteger(12500, 'en')).toBe('12,500');
    expect(formatFrameRate(23.976, 'en')).toBe('23.976');
    expect(formatFrameRate(60, 'es')).toBe('60');
    expect(formatFrameRate(null, 'en')).toBe('—');
    expect(formatGigabytes(8, 'en')).toBe('8 GB');
    expect(formatClock(65)).toBe('1:05');
    expect(formatDuration(192)).toBe('3m 12s');
    expect(formatPercent(0.424, 'en')).toBe('42%');
    expect(formatPercent(1.2, 'en')).toBe('100%');
    expect(formatPercent(0.5, 'es')).toMatch(/^50\s?%$/);
  });

  it('reads a processing speed to one decimal, so it is never taken for thousands', () => {
    expect(formatSpeed(93.344, 'es')).toBe('93,3');
    expect(formatSpeed(18, 'en')).toBe('18.0');
    expect(formatSpeed(null, 'en')).toBe('—');
  });
});
