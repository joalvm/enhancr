import { defaultAppSettings } from '@contracts';
import { useMessages } from '@i18n';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreferencesApplication } from '../src/PreferencesApplication';

function TitleProbe() {
  const { t } = useMessages('settings');
  return <span data-testid="title">{t('title')}</span>;
}

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.density;
  document.documentElement.removeAttribute('lang');
});

describe('PreferencesApplication', () => {
  it('applies theme, density, lang and switches i18n locale dynamically', () => {
    const onAppliedTheme = vi.fn();
    const { rerender } = render(
      <PreferencesApplication
        appearance={{
          ...defaultAppSettings.appearance,
          themeMode: 'manual',
          theme: 'light-contrast',
          density: 'compact',
          language: 'en',
        }}
        onAppliedTheme={onAppliedTheme}
      >
        <TitleProbe />
      </PreferencesApplication>,
    );

    expect(document.documentElement.dataset.theme).toBe('light-contrast');
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByTestId('title').textContent).toBe('Settings');
    expect(onAppliedTheme).toHaveBeenCalledWith('light-contrast');

    rerender(
      <PreferencesApplication
        appearance={{
          ...defaultAppSettings.appearance,
          themeMode: 'manual',
          theme: 'dark',
          density: 'comfortable',
          language: 'es',
        }}
        onAppliedTheme={onAppliedTheme}
      >
        <TitleProbe />
      </PreferencesApplication>,
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.density).toBe('comfortable');
    expect(document.documentElement.lang).toBe('es');
    expect(screen.getByTestId('title').textContent).toBe('Ajustes');
  });
});
