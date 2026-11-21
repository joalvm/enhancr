export function basename(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  return normalized.split('/').at(-1) ?? path;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  if (minutes === 0) return `${String(rest)}s`;
  return `${String(minutes)}m ${String(rest).padStart(2, '0')}s`;
}

export function formatFps(fps: number | null): string {
  if (fps === null || !Number.isFinite(fps)) return '—';
  return `${fps.toFixed(1)} fps`;
}

export function formatFrames(frame: number | null, total: number | null): string {
  if (frame === null || total === null) return '—';
  return `${frame.toLocaleString()} / ${total.toLocaleString()}`;
}

export function formatVram(vramMb: number | null): string {
  if (vramMb === null || vramMb <= 0) return '';
  const gb = vramMb / 1024;
  return ` · ${gb >= 8 ? Math.round(gb) : gb.toFixed(1)} GB`;
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds - hours * 3600 - minutes * 60;
  const ss = rest < 10 ? `0${rest.toFixed(1)}` : rest.toFixed(1);
  const mm = String(minutes).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatSize(bytes: number | null): string | null {
  if (bytes === null || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return mb >= 1024
    ? `${(mb / 1024).toFixed(2)} GB`
    : `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

/** Map an absolute local video path to its `media://` streaming URL. */
export function mediaUrl(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  return `media:///${encodeURIComponent(normalized).replaceAll('%2F', '/')}`;
}
