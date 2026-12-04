import type { OutputSettings } from '@contracts';
import { createI18n, formatFrameRate, type I18nInstance, type Locale } from '@i18n';
import { dimensionsOf, type Facts } from './stages';

const DEFAULT_I18N = createI18n('en');

/** The codec the file will really have: WebM holds AV1, and "automatic" tries H.265 first. */
export function shownCodec(output: OutputSettings): OutputSettings['videoCodec'] {
  if (output.container === 'webm') {
    return 'av1';
  }

  return output.videoCodec === 'auto' ? 'hevc' : output.videoCodec;
}

/** The result file in figures — `1708×960 · 60 fps · MKV · H.265`; what is not known is left out. */
export function outputFacts(
  result: Facts,
  output: OutputSettings,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string {
  const parts = [
    dimensionsOf(result),
    result.fps === null
      ? null
      : i18n.t('workspace:facts.fps', { rate: formatFrameRate(result.fps, locale) }),
    i18n.t(`workspace:result.formats.${output.container}`),
    i18n.t(`workspace:result.codecs.${shownCodec(output)}`),
  ];

  return parts.filter((part) => part !== null).join(' · ');
}

/** The last few folders of a path, the way a breadcrumb reads — `Documents › enhancr › outputs`. */
export function folderTrail(path: string, depth = 3): string {
  return path
    .replaceAll('\\', '/')
    .split('/')
    .filter((part) => part !== '')
    .slice(-depth)
    .join(' › ');
}
