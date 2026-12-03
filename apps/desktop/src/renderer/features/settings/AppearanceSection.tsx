import type {
  AppearanceSettings,
  DayTheme,
  Density,
  LanguagePreference,
  NightTheme,
  ThemeId,
  ThemeMode,
} from '@contracts';
import { useMessages } from '@i18n';
import { Field, FieldGroup, SegmentedControl, Select, type SelectOption } from '@ui';

type AppearanceSectionProps = {
  appearance: AppearanceSettings;
  onChange: (patch: Partial<AppearanceSettings>) => void;
};

/** Theme mode (system day/night vs manual), contrast theme, density, and interface language. */
export function AppearanceSection({ appearance, onChange }: AppearanceSectionProps) {
  const { t } = useMessages('settings');

  const modeOptions: readonly SelectOption<ThemeMode>[] = [
    { value: 'system', label: t('themeModeSystem') },
    { value: 'manual', label: t('themeModeManual') },
  ];

  const allThemes: readonly SelectOption<ThemeId>[] = [
    { value: 'dark', label: t('themeDark') },
    { value: 'light', label: t('themeLight') },
    { value: 'dark-contrast', label: t('themeDarkContrast') },
    { value: 'light-contrast', label: t('themeLightContrast') },
  ];

  const dayThemes: readonly SelectOption<DayTheme>[] = [
    { value: 'light', label: t('themeLight') },
    { value: 'light-contrast', label: t('themeLightContrast') },
  ];

  const nightThemes: readonly SelectOption<NightTheme>[] = [
    { value: 'dark', label: t('themeDark') },
    { value: 'dark-contrast', label: t('themeDarkContrast') },
  ];

  const densityOptions: readonly SelectOption<Density>[] = [
    { value: 'comfortable', label: t('densityComfortable') },
    { value: 'compact', label: t('densityCompact') },
  ];

  const languageOptions: readonly SelectOption<LanguagePreference>[] = [
    { value: 'system', label: t('languageSystem') },
    { value: 'en', label: t('languageEn') },
    { value: 'es', label: t('languageEs') },
  ];

  return (
    <FieldGroup title={t('appearance')}>
      <Field label={t('language')}>
        <Select
          label={t('language')}
          options={languageOptions}
          value={appearance.language}
          onChange={(language) => onChange({ language: language as LanguagePreference })}
        />
      </Field>
      <Field label={t('themeMode')}>
        <SegmentedControl
          label={t('themeMode')}
          options={modeOptions}
          value={appearance.themeMode}
          onChange={(themeMode) => onChange({ themeMode })}
        />
      </Field>
      {appearance.themeMode === 'manual' ? (
        <Field label={t('theme')}>
          <Select
            label={t('theme')}
            options={allThemes}
            value={appearance.theme}
            onChange={(theme) => onChange({ theme: theme as ThemeId })}
          />
        </Field>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('dayTheme')}>
            <Select
              label={t('dayTheme')}
              options={dayThemes}
              value={appearance.dayTheme}
              onChange={(dayTheme) => onChange({ dayTheme: dayTheme as DayTheme })}
            />
          </Field>
          <Field label={t('nightTheme')}>
            <Select
              label={t('nightTheme')}
              options={nightThemes}
              value={appearance.nightTheme}
              onChange={(nightTheme) => onChange({ nightTheme: nightTheme as NightTheme })}
            />
          </Field>
        </div>
      )}
      <Field label={t('density')}>
        <SegmentedControl
          label={t('density')}
          options={densityOptions}
          value={appearance.density}
          onChange={(density) => onChange({ density })}
        />
      </Field>
    </FieldGroup>
  );
}
