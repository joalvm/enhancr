import { describe, expect, it } from 'vitest';
import { backendCommandSchema, backendEventSchema } from '../src/backend-protocol.js';
import { exportRequestSchema } from '../src/export.js';

const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const MEDIA = '11111111-2222-4333-8444-555555555555';
const EXPORT = '22222222-2222-4222-8222-222222222222';
const FOLDER = 'D:/projects/a-project/processed/clip/9f2c41d7a8b34e6f';

const REQUEST = {
  id: EXPORT,
  project: {
    id: PROJECT,
    media: [
      {
        id: MEDIA,
        path: 'C:/videos/clip.mp4',
        name: 'clip.mp4',
        width: 1920,
        height: 1080,
        fpsNum: 24,
        fpsDen: 1,
        frameCount: 1440,
      },
    ],
    canvas: { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 },
    tracks: [
      {
        kind: 'video',
        clips: [{ mediaId: MEDIA, sourceStart: 100, sourceEnd: 700 }],
      },
    ],
    steps: [{ kind: 'upscale', model: 'realesrgan-animevideo-x2', tiling: false, numStreams: 4 }],
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    createdAt: 1,
    updatedAt: 2,
  },
  processed: { [MEDIA]: FOLDER },
};

describe('exportRequestSchema', () => {
  it('carries the project as it stands and, by medium, where its processed material lives', () => {
    const request = exportRequestSchema.parse(REQUEST);

    expect(request.processed[MEDIA]).toBe(FOLDER);
    expect(request.project.tracks[0].clips[0]?.sourceStart).toBe(100);
  });

  it('is still an export when nothing was processed: a project that only cuts names no folder', () => {
    expect(exportRequestSchema.safeParse({ ...REQUEST, processed: {} }).success).toBe(true);
  });

  it('refuses a request without its own id', () => {
    expect(exportRequestSchema.safeParse({ ...REQUEST, id: undefined }).success).toBe(false);
    expect(exportRequestSchema.safeParse({ ...REQUEST, id: 'the export' }).success).toBe(false);
  });

  it('refuses a folder given for anything but a medium, and a folder with no name', () => {
    const stray = { ...REQUEST, processed: { 'clip.mp4': FOLDER } };
    const nameless = { ...REQUEST, processed: { [MEDIA]: '' } };

    expect(exportRequestSchema.safeParse(stray).success).toBe(false);
    expect(exportRequestSchema.safeParse(nameless).success).toBe(false);
  });
});

describe('export events', () => {
  it('tell how an export goes under its own id: its stage, how far it is, what it says, how it ended', () => {
    const stage = backendEventSchema.parse({
      type: 'export.stage',
      exportId: EXPORT,
      stage: 'render',
      label: 'Composing',
    });
    const progress = backendEventSchema.parse({
      type: 'export.progress',
      exportId: EXPORT,
      frame: 120,
      totalFrames: 600,
      fps: 30,
      etaSeconds: 16,
    });
    const log = backendEventSchema.parse({ type: 'export.log', exportId: EXPORT, line: 'Saved' });
    const done = backendEventSchema.parse({
      type: 'export.done',
      exportId: EXPORT,
      ok: true,
      output: { path: 'D:/videos/clip_enhancr.mkv', bytes: 1024 },
    });

    expect(stage).toEqual({
      type: 'export.stage',
      exportId: EXPORT,
      stage: 'render',
      label: 'Composing',
    });
    expect(progress.totalFrames).toBe(600);
    expect(log.line).toBe('Saved');
    expect(done).toEqual({
      type: 'export.done',
      exportId: EXPORT,
      ok: true,
      output: { path: 'D:/videos/clip_enhancr.mkv', bytes: 1024 },
    });
  });

  it('never let an export that failed go without its coded error, nor end without a size', () => {
    const silent = { type: 'export.done', exportId: EXPORT, ok: false };
    const bare = { ...silent, error: 'failed' };
    const sizeless = {
      type: 'export.done',
      exportId: EXPORT,
      ok: true,
      output: { path: 'D:/out.mkv' },
    };

    expect(backendEventSchema.safeParse(silent).success).toBe(false);
    expect(backendEventSchema.safeParse(bare).success).toBe(false);
    expect(backendEventSchema.safeParse(sizeless).success).toBe(false);
  });

  it('never name an export by a field named id: main would read the line as an answer', () => {
    const byId = backendEventSchema.safeParse({ type: 'export.done', id: EXPORT, ok: true });
    const nameless = backendEventSchema.safeParse({ type: 'export.log', line: 'Saved' });

    expect(byId.success).toBe(false);
    expect(nameless.success).toBe(false);
  });

  it('are not a job’s: what is not of the queue does not touch its store', () => {
    const told = backendEventSchema.safeParse({
      type: 'export.stage',
      jobId: EXPORT,
      stage: 'render',
      label: 'Composing',
    });

    expect(told.success).toBe(false);
  });

  it('is asked of the backend, and stopped, as two commands and no more', () => {
    expect(backendCommandSchema.parse('export.run')).toBe('export.run');
    expect(backendCommandSchema.parse('export.cancel')).toBe('export.cancel');
    expect(backendCommandSchema.safeParse('export.pause').success).toBe(false);
  });
});
