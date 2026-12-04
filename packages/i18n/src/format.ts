import type { Locale } from './resources';

const DASH = '—';

/** Formats an integer count using the active locale grouping separators. */
export function formatInteger(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value));
}

/** Formats a frame rate with up to 3 decimal places (`23.976`, `29.97`, `60`). */
export function formatFrameRate(fps: number | null, locale: Locale): string {
  if (fps === null || !Number.isFinite(fps) || fps <= 0) {
    return DASH;
  }

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(fps);
}

/**
 * Formats how many frames a second the GPU makes, always to one decimal (`18,4`): unlike a
 * video's rate it has no exact value to keep, and three decimals in Spanish read as thousands.
 */
export function formatSpeed(fps: number | null, locale: Locale): string {
  if (fps === null || !Number.isFinite(fps) || fps <= 0) {
    return DASH;
  }

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(fps);
}

/** Formats a 0–1 share as a whole percentage the locale's way (`42%`, `42 %`). */
export function formatPercent(share: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    Math.max(0, Math.min(1, share)),
  );
}

/** Formats gigabytes (e.g. VRAM) using locale decimal formatting. */
export function formatGigabytes(gb: number, locale: Locale): string {
  const value = new Intl.NumberFormat(locale, {
    minimumFractionDigits: Number.isInteger(gb) ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(gb);

  return `${value} GB`;
}

/** Formats a video position as `m:ss` or `h:mm:ss`. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

/** Formats elapsed or remaining duration compactly (`42s`, `3m 12s`, `1h 04m`). */
export function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0 || !Number.isFinite(seconds)) {
    return DASH;
  }

  const whole = Math.round(seconds);

  if (whole < 60) {
    return `${whole}s`;
  }

  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;

  if (minutes < 60) {
    return `${minutes}m ${String(rest).padStart(2, '0')}s`;
  }

  const hours = Math.floor(minutes / 60);

  return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** Formats a wall-clock timestamp in short locale-aware time (`14:35` / `2:35 PM`). */
export function formatTimeOfDay(epochMs: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(epochMs),
  );
}
