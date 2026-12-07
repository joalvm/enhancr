import { describe, expect, it } from 'vitest';
import { ASPECT_RATIOS, projectSchema, projectSummarySchema } from '../src/project.js';

const ID = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const OTHER = '11111111-2222-4333-8444-555555555555';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const MEDIA = {
  id: OTHER,
  path: 'C:/videos/clip.mp4',
  name: 'clip.mp4',
  width: 1920,
  height: 1080,
  fpsNum: 24,
  fpsDen: 1,
  frameCount: 1440,
};

const CANVAS = { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 };

const STEP = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'upscale',
  model: 'realesrgan-animevideo-x2',
  tiling: false,
  numStreams: 4,
};

function projectWith(overrides: object = {}) {
  return {
    id: ID,
    media: [MEDIA],
    canvas: CANVAS,
    tracks: [{ kind: 'video', clips: [{ mediaId: OTHER, sourceStart: 0, sourceEnd: 1440 }] }],
    steps: [STEP],
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  };
}

function trackWith(clips: object[]) {
  return [{ kind: 'video', clips }];
}

describe('project', () => {
  it('is media, a canvas, one video track with clips, the steps and the output', () => {
    const parsed = projectSchema.parse(projectWith());

    expect(parsed.tracks[0].clips[0]).toMatchObject({ sourceStart: 0, sourceEnd: 1440 });
    expect(parsed.steps).toHaveLength(1);
  });

  it('is a project that only cuts, with no steps at all', () => {
    expect(projectSchema.safeParse(projectWith({ steps: [] })).success).toBe(true);
  });

  it('is a project with no media yet', () => {
    const parsed = projectSchema.parse(projectWith({ media: [], tracks: trackWith([]) }));

    expect(parsed.tracks[0].clips).toEqual([]);
  });

  it('is not a project without its video track', () => {
    expect(projectSchema.safeParse(projectWith({ tracks: [] })).success).toBe(false);
    expect(projectSchema.safeParse(projectWith({ tracks: [{}] })).success).toBe(false);
  });

  it('refuses a clip that names a media the project does not have', () => {
    const clips = [{ mediaId: ID, sourceStart: 0, sourceEnd: 10 }];

    expect(projectSchema.safeParse(projectWith({ tracks: trackWith(clips) })).success).toBe(false);
  });

  it('refuses a clip that reaches past the end of its media', () => {
    const clips = [{ mediaId: OTHER, sourceStart: 0, sourceEnd: 1441 }];

    expect(projectSchema.safeParse(projectWith({ tracks: trackWith(clips) })).success).toBe(false);
  });

  it('refuses a clip that ends where it starts', () => {
    const clips = [{ mediaId: OTHER, sourceStart: 10, sourceEnd: 10 }];

    expect(projectSchema.safeParse(projectWith({ tracks: trackWith(clips) })).success).toBe(false);
  });

  it('gives a new medium and a new clip ids of their own', () => {
    const noClips = projectSchema.parse(
      projectWith({ media: [{ ...MEDIA, id: undefined }], tracks: trackWith([]) }),
    );
    const whole = projectSchema.parse(projectWith());

    expect(noClips.media[0]?.id).toMatch(UUID);
    expect(whole.tracks[0].clips[0]?.id).toMatch(UUID);
  });

  it('centres a new clip inside the canvas at zoom one', () => {
    const parsed = projectSchema.parse(
      projectWith({ tracks: trackWith([{ mediaId: OTHER, sourceStart: 0, sourceEnd: 10 }]) }),
    );

    expect(parsed.tracks[0].clips[0]?.framing).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it('keeps the framing inside its bounds', () => {
    const framed = (framing: object) =>
      projectSchema.safeParse(
        projectWith({
          tracks: trackWith([{ mediaId: OTHER, sourceStart: 0, sourceEnd: 10, framing }]),
        }),
      ).success;

    expect(framed({ zoom: 0.01, x: -1, y: 1 })).toBe(true);
    expect(framed({ zoom: 100 })).toBe(true);
    expect(framed({ zoom: 0 })).toBe(false);
    expect(framed({ zoom: 101 })).toBe(false);
    expect(framed({ x: 1.5 })).toBe(false);
    expect(framed({ y: -1.5 })).toBe(false);
  });

  it('needs a canvas with a size and an exact frame rate', () => {
    const canvas = (overrides: object) =>
      projectSchema.safeParse(projectWith({ canvas: { ...CANVAS, ...overrides } })).success;

    expect(canvas({ fpsDen: 1001 })).toBe(true);
    expect(canvas({ fpsDen: 0 })).toBe(false);
    expect(canvas({ width: 0 })).toBe(false);
  });

  it('takes only whole frames from a media that declares how many it holds', () => {
    const media = (overrides: object) =>
      projectSchema.safeParse(projectWith({ media: [{ ...MEDIA, ...overrides }] })).success;

    expect(media({ frameCount: 1500 })).toBe(true);
    expect(media({ frameCount: null })).toBe(false);
    expect(media({ frameCount: 1422.5 })).toBe(false);
  });
});

describe('ASPECT_RATIOS', () => {
  it('offers the shapes a canvas can take', () => {
    expect(ASPECT_RATIOS).toEqual(['16:9', '9:16', '1:1', '4:3', '3:4', '4:5', '21:9']);
  });
});

describe('project summary', () => {
  it('is what the list of projects shows of one', () => {
    const parsed = projectSummarySchema.parse({
      id: ID,
      canvas: CANVAS,
      frames: 1440,
      createdAt: 1,
      updatedAt: 2,
    });

    expect(parsed.frames).toBe(1440);
  });

  it('is not a summary of a timeline with a negative length', () => {
    const parsed = projectSummarySchema.safeParse({
      id: ID,
      canvas: CANVAS,
      frames: -1,
      createdAt: 1,
      updatedAt: 2,
    });

    expect(parsed.success).toBe(false);
  });
});
