import { jobErrorCodeSchema } from '@contracts';
import { resources } from '@i18n';
import { describe, expect, it } from 'vitest';

describe('error messages', () => {
  it('gives every failure code a job can end with its own words in both languages', () => {
    for (const locale of ['en', 'es'] as const) {
      const words: Record<string, string> = resources[locale].errors;

      for (const code of jobErrorCodeSchema.options) {
        expect(words[code]?.trim(), `${locale} has nothing to say for ${code}`).toBeTruthy();
      }
    }
  });
});
