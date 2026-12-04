import { describe, expect, it } from 'vitest';
import { fileOf, parseRange, typeOf } from '../../../src/main/window/media-source';
import { mediaUrl } from '../../../src/renderer/media/format';

describe('the media URL', () => {
  it('carries a path with a drive letter and spaces, and gives it back unchanged', () => {
    const path = 'C:\\Users\\alex doe\\Downloads\\family trip 1.mp4';

    expect(mediaUrl(path)).toBe(
      'media://localhost/C%3A/Users/alex%20doe/Downloads/family%20trip%201.mp4',
    );
    expect(fileOf(mediaUrl(path))).toBe('C:/Users/alex doe/Downloads/family trip 1.mp4');
  });

  it('keeps a POSIX path, with characters a URL would otherwise read, whole', () => {
    const path = '/home/alex/vídeos/clip [1]#2.mkv';

    expect(fileOf(mediaUrl(path))).toBe(path);
  });

  it('serves the same file when the player asks to start at a time', () => {
    const path = 'C:\\v\\clip.mp4';

    expect(fileOf(`${mediaUrl(path)}#t=1`)).toBe('C:/v/clip.mp4');
  });

  it('names a host: Chromium rejects a standard scheme whose host is empty', () => {
    expect(new URL(mediaUrl('C:/v/clip.mp4')).host).not.toBe('');
  });

  it('is refused for anything but a plain path', () => {
    expect(fileOf('media://localhost/')).toBeNull();
    expect(fileOf('not a url')).toBeNull();
    expect(fileOf('media://localhost/%E0%A4%A')).toBeNull();
  });
});

describe('byte ranges', () => {
  it('an open end runs to the last byte', () => {
    expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
  });

  it('a closed range keeps its bounds, inclusive', () => {
    expect(parseRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 });
  });

  it('an end past the file is clamped to it', () => {
    expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
  });

  it('a suffix range is the last so many bytes', () => {
    expect(parseRange('bytes=-30', 100)).toEqual({ start: 70, end: 99 });
  });

  it('a start past the file cannot be satisfied', () => {
    expect(parseRange('bytes=100-', 100)).toBe('unsatisfiable');
    expect(parseRange('bytes=0-', 0)).toBe('unsatisfiable');
  });

  it('anything that is not one byte range gets the whole file', () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange('bytes=0-1,5-9', 100)).toBeNull();
    expect(parseRange('items=0-1', 100)).toBeNull();
    expect(parseRange('bytes=9-0', 100)).toBeNull();
    expect(parseRange('bytes=a-', 100)).toBeNull();
  });
});

describe('content types', () => {
  it('each container the player may open is named as video, whatever the case', () => {
    expect(typeOf('C:/v/Clip.MP4')).toBe('video/mp4');
    expect(typeOf('C:/v/clip.mov')).toBe('video/mp4');
    expect(typeOf('/v/clip.webm')).toBe('video/webm');
    expect(typeOf('/v/clip.mkv')).toBe('video/x-matroska');
  });

  it('what is not a video has no type, and so is not served', () => {
    expect(typeOf('/v/notes.txt')).toBeNull();
    expect(typeOf('/v/noextension')).toBeNull();
  });
});
