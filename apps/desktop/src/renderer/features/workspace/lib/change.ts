import { createI18n, formatInteger, type I18nInstance, type Locale } from '@i18n';
import { qualityLabel } from '../../../media/format';
import type { Facts } from './stages';

const DEFAULT_I18N = createI18n('en');

/**
 * What one step changes about the clip, as a card's chip says it: the size
 * people talk about, `480p → 960p`, or the rate in whole frames, `24 → 60 fps`.
 * Null when it changes neither, or either side is not known.
 */
export function changeOf(
  before: Facts,
  after: Facts,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string | null {
  if (before.height !== null && after.height !== null && before.height !== after.height) {
    return i18n.t('workspace:step.change.size', {
      from: qualityLabel(before.height) ?? '',
      to: qualityLabel(after.height) ?? '',
    });
  }

  if (before.fps !== null && after.fps !== null && before.fps !== after.fps) {
    return i18n.t('workspace:step.change.fps', {
      from: formatInteger(Math.round(before.fps), locale),
      to: formatInteger(Math.round(after.fps), locale),
    });
  }

  return null;
}
