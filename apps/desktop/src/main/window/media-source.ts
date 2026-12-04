/**
 * What the preview player is allowed to load, and how its requests are read.
 * Pure: no Electron here, so it is tested like any other logic.
 */

/** Extensions the picker offers are the ones the player may stream. */
const VIDEO_TYPES: Readonly<Record<string, string>> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  ts: 'video/mp2t',
  m2ts: 'video/mp2t',
  flv: 'video/x-flv',
  wmv: 'video/x-ms-wmv',
  gif: 'image/gif',
};

export type ByteRange = { start: number; end: number };

/** The scheme's host. Chromium refuses a standard scheme whose host is empty. */
const MEDIA_HOST = 'localhost';

/** The video type a file is served as, or null for what is not a video. */
export function typeOf(file: string): string | null {
  const dot = file.lastIndexOf('.');
  const extension = dot === -1 ? '' : file.slice(dot + 1).toLowerCase();

  return VIDEO_TYPES[extension] ?? null;
}

/**
 * The local file a `media://` address names; null for anything that is not one plain path.
 * A fragment such as `#t=1` tells the player where to start, not which file, so it is ignored.
 */
export function fileOf(url: string): string | null {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'media:' || parsed.host !== MEDIA_HOST || parsed.search !== '') {
    return null;
  }

  try {
    // `/C:/…` loses its leading slash on Windows; `//home/…` keeps the one that makes it absolute.
    const file = decodeURIComponent(parsed.pathname.slice(1));

    return file === '' ? null : file;
  } catch {
    return null;
  }
}

/**
 * The bytes a `Range` header asks for, clamped to a file of `size` bytes.
 * Null asks for the whole file; `unsatisfiable` names bytes the file does not have.
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  if (header === null) {
    return null;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());

  // Several ranges, or a unit other than bytes: a whole-file answer is always correct.
  if (match === null || (match[1] === '' && match[2] === '')) {
    return null;
  }

  const start = match[1] === '' ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const requestedEnd = match[1] === '' || match[2] === '' ? size - 1 : Number(match[2]);

  if (start >= size) {
    return 'unsatisfiable';
  }

  if (requestedEnd < start) {
    return null;
  }

  return { start, end: Math.min(requestedEnd, size - 1) };
}
