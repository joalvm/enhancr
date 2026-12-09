import { describe, expect, it } from 'vitest';
import { ipcCommandSchema, ipcEventSchema } from '../src/ipc.js';
import { appSettingsSchema, defaultAppSettings } from '../src/settings.js';

const spec = {
  id: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
  inputPath: 'C:/videos/clip.mp4',
  output: {
    directory: null,
    container: 'mkv',
    videoCodec: 'auto',
    quality: 18,
    hardwareEncoder: true,
  },
  steps: [
    { id: '11111111-2222-4333-8444-555555555555', kind: 'upscale', model: 'm', tiling: false },
  ],
  createdAt: 1,
};

const ID = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const CANVAS = { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 };
const OUTPUT = {
  directory: null,
  container: 'mkv',
  videoCodec: 'auto',
  quality: 18,
  hardwareEncoder: true,
};

describe('IPC commands', () => {
  it('jobs:create refuses a spec that is not a job', () => {
    const parsed = ipcCommandSchema.safeParse({
      type: 'jobs:create',
      spec: { ...spec, steps: [] },
    });

    expect(parsed.success).toBe(false);
  });

  it('jobs:create accepts a whole job', () => {
    const parsed = ipcCommandSchema.safeParse({ type: 'jobs:create', spec });

    expect(parsed.success).toBe(true);
  });

  it('settings:set refuses settings the schema does not know', () => {
    const parsed = ipcCommandSchema.safeParse({
      type: 'settings:set',
      settings: { hardware: { numStreams: 0 } },
    });

    expect(parsed.success).toBe(false);
  });
});

describe('the backend status', () => {
  it('can be asked for, not only waited on: a window that loads late must not miss it', () => {
    expect(ipcCommandSchema.safeParse({ type: 'app:getState' }).success).toBe(true);
  });
});

describe('opening folders', () => {
  it('jobs:reveal names a job; no command opens whatever path the renderer sends', () => {
    expect(ipcCommandSchema.safeParse({ type: 'jobs:reveal', id: 'a' }).success).toBe(true);
    expect(ipcCommandSchema.safeParse({ type: 'shell:openPath', path: 'C:/Windows' }).success).toBe(
      false,
    );
    expect(
      ipcCommandSchema.safeParse({ type: 'shell:openFolder', folder: 'C:/Windows' }).success,
    ).toBe(false);
  });
});

describe('project commands', () => {
  it('open and delete take only the id of a project, never a path', () => {
    expect(ipcCommandSchema.safeParse({ type: 'project:open', id: ID }).success).toBe(true);
    expect(
      ipcCommandSchema.safeParse({ type: 'project:open', id: '../../Documents' }).success,
    ).toBe(false);
    expect(ipcCommandSchema.safeParse({ type: 'project:delete', path: 'C:/Windows' }).success).toBe(
      false,
    );
  });

  it('save keeps only a whole project', () => {
    const project = {
      id: ID,
      media: [],
      canvas: CANVAS,
      tracks: [],
      steps: [],
      createdAt: 1,
      updatedAt: 2,
    };
    const parsed = ipcCommandSchema.safeParse({ type: 'project:save', project });

    expect(parsed.success).toBe(false);
    expect(
      ipcCommandSchema.safeParse({
        type: 'project:save',
        project: { ...project, tracks: [{ kind: 'video', clips: [] }], output: OUTPUT },
      }).success,
    ).toBe(true);
  });

  it("accept a projects folder of the user's choice, or none", () => {
    expect(appSettingsSchema.safeParse({ paths: { projectsDir: 'D:/Video' } }).success).toBe(true);
    expect(appSettingsSchema.parse({}).paths.projectsDir).toBeUndefined();
  });
});

describe('IPC events', () => {
  it('window:state says whether the window fills the screen', () => {
    expect(ipcEventSchema.safeParse({ type: 'window:state', maximized: true }).success).toBe(true);
    expect(ipcEventSchema.safeParse({ type: 'window:state' }).success).toBe(false);
  });

  it('job:updated carries a whole, valid job state', () => {
    const state = {
      spec,
      status: 'running',
      stage: 'render',
      progress: 0.5,
      fps: 12.5,
      etaSeconds: 10,
      currentFrame: 50,
      totalFrames: 100,
      error: null,
      startedAt: 1,
      finishedAt: null,
    };

    expect(ipcEventSchema.safeParse({ type: 'job:updated', state }).success).toBe(true);
    expect(
      ipcEventSchema.safeParse({ type: 'job:updated', state: { ...state, progress: 1.5 } }).success,
    ).toBe(false);
  });

  it('job:log names the job and carries one line', () => {
    const parsed = ipcEventSchema.parse({
      type: 'job:log',
      id: 'a',
      line: 'Script evaluation done',
    });

    expect(parsed.type).toBe('job:log');
  });
});

describe('settings', () => {
  it('come from an empty object — the defaults are the schema', () => {
    expect(appSettingsSchema.parse({})).toEqual(defaultAppSettings);
  });

  it('forget the keys an older version saved', () => {
    const parsed = appSettingsSchema.parse({
      general: { theme: 'dark', language: 'es', keepAwake: true },
      hardware: { defaultBackend: 'tensorrt', engineCacheDir: null },
    });

    expect(parsed).not.toHaveProperty('general');
    expect(parsed.hardware).not.toHaveProperty('defaultBackend');
  });
});

const WANTED = {
  media: ID,
  source: 'C:/videos/clip.mp4',
  frameCount: 240,
  fpsNum: 24,
  fpsDen: 1,
  index: 1,
};
const TARGET = { project: ID, steps: spec.steps, blocks: [WANTED] };

describe('processing commands', () => {
  it('setTarget takes a whole target: the project, its chain and the blocks it needs', () => {
    const parsed = ipcCommandSchema.safeParse({ type: 'processing:setTarget', target: TARGET });
    const broken = ipcCommandSchema.safeParse({
      type: 'processing:setTarget',
      target: { ...TARGET, blocks: [{ ...WANTED, index: -1 }] },
    });

    expect(parsed.success).toBe(true);
    expect(broken.success).toBe(false);
  });

  it('stop takes nothing: there is nothing to choose about stopping', () => {
    expect(ipcCommandSchema.safeParse({ type: 'processing:stop' }).success).toBe(true);
  });

  it('inventory asks about a target, and about nothing the renderer could point at', () => {
    expect(
      ipcCommandSchema.safeParse({ type: 'processing:inventory', target: TARGET }).success,
    ).toBe(true);
    expect(
      ipcCommandSchema.safeParse({ type: 'processing:inventory', folder: 'C:/Windows' }).success,
    ).toBe(false);
  });
});

describe('the processing event', () => {
  it('processing:state carries a whole state: two counts, the block held, the failure if any', () => {
    const state = {
      done: 1,
      pending: 2,
      active: { block: { media: ID, index: 3 }, progress: 0.25 },
      failure: null,
    };

    expect(ipcEventSchema.safeParse({ type: 'processing:state', state }).success).toBe(true);
    expect(
      ipcEventSchema.safeParse({
        type: 'processing:state',
        state: { ...state, active: { block: WANTED, progress: 2 } },
      }).success,
    ).toBe(false);
    expect(
      ipcEventSchema.safeParse({
        type: 'processing:state',
        state: { done: 0, pending: 0, active: null, failure: null },
      }).success,
    ).toBe(true);
  });
});
