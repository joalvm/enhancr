import type { AppearanceSettings, ThemeId } from '@contracts';
import { useEffect, useState } from 'react';
import { resolveTheme } from './resolve-theme';

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }

  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

/** Subscribes to OS light/dark changes and returns the concrete active theme id. */
export function useAppliedTheme(appearance: AppearanceSettings): ThemeId {
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const media = window.matchMedia(DARK_MEDIA_QUERY);
    setSystemDark(media.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };

    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return resolveTheme(appearance, systemDark);
}
