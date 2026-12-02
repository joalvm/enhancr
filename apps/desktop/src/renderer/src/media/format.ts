import type { VideoProbe } from '@contracts';

/** How a video's time reads; unknown parts are left out rather than guessed. */
export function formatDuration(seconds: number | null, withFrames = false): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const whole = Math.floor(rest).toString().padStart(2, '0');
  const head =
    hours > 0 ? `${String(hours)}:${minutes.toString().padStart(2, '0')}` : minutes.toString();
  const tail = withFrames ? rest.toFixed(2).padStart(5, '0') : whole;

  return `${head}:${tail}`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }

  const minutes = Math.floor(seconds / 60);
  const rest = Math.ceil(seconds % 60)
    .toString()
    .padStart(2, '0');

  return minutes === 0 ? `${rest}s` : `${String(minutes)}m ${rest}s`;
}

/** When a job was queued: `HH:MM` if today, `DD/MM HH:MM` on earlier days. */
export function formatTimestamp(ms: number, now = Date.now()): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '—';
  }

  const date = new Date(ms);
  const today = new Date(now);
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  if (sameDay) {
    return time;
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');

  return `${day}/${month} ${time}`;
}

/** A frame rate as people write it: `24`, `23.976`, `29.97` — a whole one keeps its zeros. */
export function formatRate(fps: number | null): string {
  if (fps === null || !Number.isFinite(fps) || fps <= 0) {
    return '—';
  }

  const text = fps.toFixed(fps % 1 === 0 ? 0 : 3);

  return text.includes('.') ? text.replace(/0+$/, '') : text;
}

export function formatSize(bytes: number | null): string {
  if (bytes === null || bytes <= 0) {
    return '—';
  }

  const mb = bytes / (1024 * 1024);

  return mb >= 1024
    ? `${(mb / 1024).toFixed(2)} GB`
    : `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

export function basename(path: string): string {
  return path.replaceAll('\\', '/').split('/').at(-1) ?? path;
}

/** A picture's height as it is talked about — `480p`, `1080p`, `4K`; not known without one. */
export function qualityLabel(height: number | null): string | null {
  if (height === null) {
    return null;
  }

  if (height >= 4320) {
    return '8K';
  }

  if (height >= 2160) {
    return '4K';
  }

  return `${String(Math.round(height))}p`;
}

export function parentFolder(path: string): string {
  const parts = path.replaceAll('\\', '/').split('/');

  return parts.slice(0, -1).join('/') || '/';
}

/** Where the main process serves local videos from; a standard scheme needs a host. */
const MEDIA_ORIGIN = 'media://localhost';

/** Maps an absolute local video path to the `media://` address the preview player loads. */
export function mediaUrl(path: string): string {
  const normalized = path.replaceAll('\\', '/');

  return `${MEDIA_ORIGIN}/${encodeURIComponent(normalized).replaceAll('%2F', '/')}`;
}

export function framesOf(probe: VideoProbe): number | null {
  if (probe.frameCount !== null) {
    return probe.frameCount;
  }

  const { durationSeconds: duration, fps } = probe;

  return duration !== null && fps !== null ? Math.round(duration * fps) : null;
}
