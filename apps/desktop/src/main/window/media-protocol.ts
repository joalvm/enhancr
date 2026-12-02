import { createReadStream, promises as fs } from 'node:fs';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import { fileOf, parseRange, typeOf } from './media-source';

/**
 * `media://` streams the user's own videos to the renderer's <video> element.
 * The privilege must be granted before the app is ready, so this runs at
 * module load; the handler itself is registered once the app is up.
 */
export function grantMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'media',
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
    },
  ]);
}

export function registerMediaProtocol(): void {
  protocol.handle('media', async (request) => {
    const file = fileOf(request.url);
    const type = file === null ? null : typeOf(file);

    if (file === null || type === null) {
      return new Response('Unsupported media type', { status: 415 });
    }

    try {
      return await serve(file, type, request.headers.get('range'), request.method === 'HEAD');
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

/**
 * The file, or the slice a range asks for. A player reads a video in slices —
 * to look at the end of a long file it must be able to ask for only that.
 */
async function serve(
  file: string,
  type: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  const { size } = await fs.stat(file);
  const range = parseRange(rangeHeader, size);

  if (range === 'unsatisfiable') {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${String(size)}` },
    });
  }

  const slice = range === null ? {} : { start: range.start, end: range.end };
  const length = range === null ? size : range.end - range.start + 1;
  const status = range === null ? 200 : 206;
  const headers = {
    'Accept-Ranges': 'bytes',
    'Content-Length': String(length),
    'Content-Type': type,
    ...(range === null
      ? {}
      : { 'Content-Range': `bytes ${String(range.start)}-${String(range.end)}/${String(size)}` }),
  };

  if (headOnly) {
    return new Response(null, { status, headers });
  }

  return new Response(Readable.toWeb(createReadStream(file, slice)), { status, headers });
}
