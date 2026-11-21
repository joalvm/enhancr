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
