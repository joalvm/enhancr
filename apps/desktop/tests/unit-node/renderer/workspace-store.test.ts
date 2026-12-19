import { defaultAppSettings, type RestoreStep, type VideoProbe } from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  newDeband,
  newInterpolate,
  newSharpen,
  newTemporal,
  newUpscale,
} from '../../../src/renderer/features/workspace/lib/steps';
import type { WorkspaceDeps } from '../../../src/renderer/features/workspace/workspace.slice';
import { createWorkspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

/** A workspace whose main process answers what the test says, and nothing about previews. */
function workspaceOf(deps: Pick<WorkspaceDeps, 'probe' | 'createJob'>) {
  return createWorkspaceStore({
    ...deps,
    startPreview: async () => undefined,
    cancelPreview: async () => undefined,
  });
}

/** Lets the promises already started run before the next line. */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function probeOf(path: string): VideoProbe {
  return {
    path,
    width: 854,
    height: 480,
    fps: 24,
    fpsNum: 24,
    fpsDen: 1,
    durationSeconds: 59.25,
    frameCount: 1422,
    pixFmt: 'yuv420p',
    bitDepth: 8,
    sizeBytes: 12_900_000,
    streams: [],
  };
}

const OFFLINE = 'The backend is not connected';

describe('the video on the stage', () => {
  it('is marked unread when the backend refuses it, and nothing is invented about it', async () => {
    const workspace = workspaceOf({
      probe: async () => {
        throw new Error(OFFLINE);
      },
      createJob: async () => undefined,
    });

    await workspace.getState().open('C:/v/clip.mp4');

    expect(workspace.getState()).toMatchObject({
      source: 'C:/v/clip.mp4',
      probe: null,
      probeFailed: true,
    });
  });

  it('is read once the backend is back, if it was opened before the backend was ready', async () => {
    let ready = false;
    const workspace = workspaceOf({
      probe: async (path) => {
        if (!ready) {
          throw new Error(OFFLINE);
        }

        return probeOf(path);
      },
      createJob: async () => undefined,
    });

    await workspace.getState().open('C:/v/clip.mp4');

    ready = true;
    workspace.getState().refresh();
    await settle();
    await settle();

    expect(workspace.getState()).toMatchObject({
      source: 'C:/v/clip.mp4',
      probeFailed: false,
      probe: { width: 854 },
    });
  });

  it('is not asked about again when it was already read', async () => {
    let asked = 0;
    const workspace = workspaceOf({
      probe: async (path) => {
        asked += 1;

        return probeOf(path);
      },
      createJob: async () => undefined,
    });

    await workspace.getState().open('C:/v/clip.mp4');
    workspace.getState().refresh();
    await settle();

    expect(asked).toBe(1);
  });
});

describe('queuing the chain', () => {
  it('refuses a chain with no video, and one with no option on, without asking the main process', async () => {
    const asked: unknown[] = [];
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async (spec) => {
        asked.push(spec);

        return undefined;
      },
    });

    expect(await workspace.getState().submit(false)).toBe(false);

    await workspace.getState().open('C:/v/clip.mp4');

    expect(await workspace.getState().submit(false)).toBe(false);
    expect(asked).toHaveLength(0);
  });

  it('hands over the video, the options in order and the output as one job', async () => {
    const asked: unknown[] = [];
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async (spec) => {
        asked.push(spec);

        return undefined;
      },
    });

    await workspace.getState().open('C:/v/clip.mp4');
    workspace.getState().setOutput((output) => ({ ...output, container: 'mp4' }));
    workspace.getState().setOption('sharpen', newSharpen());
    workspace.getState().setOption('upscale', newUpscale('m', defaultAppSettings, 2160));

    expect(await workspace.getState().submit(false)).toBe(true);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      inputPath: 'C:/v/clip.mp4',
      output: { container: 'mp4' },
      steps: [
        expect.objectContaining({ kind: 'upscale' }),
        expect.objectContaining({ kind: 'sharpen' }),
      ],
    });
  });
});

describe('setting an option', () => {
  it('puts it in the order the video goes through the options, and replaces it in place', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });

    workspace.getState().setOption('sharpen', newSharpen());
    workspace.getState().setOption('deband', newDeband());
    workspace.getState().setOption('temporal', newTemporal());

    expect(workspace.getState().steps.map((step) => step.kind)).toEqual([
      'deband',
      'temporal',
      'sharpen',
    ]);

    const replaced = newDeband();
    workspace.getState().setOption('deband', replaced);

    expect(workspace.getState().steps).toEqual([replaced, expect.anything(), expect.anything()]);
  });

  it('takes it out for null', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });

    workspace.getState().setOption('deband', newDeband());
    workspace.getState().setOption('deband', null);

    expect(workspace.getState().steps).toEqual([]);
  });

  it('makes the chain the own work of the person, until a preset is loaded again', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });
    const step = newDeband();

    workspace.getState().applyPreset('vhs', [step]);

    expect(workspace.getState()).toMatchObject({ preset: 'vhs', steps: [step] });

    workspace.getState().setOption('deband', newDeband());

    expect(workspace.getState().preset).toBeNull();
  });
});

describe('a preset', () => {
  it('replaces the chain and opens its first option', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });

    workspace.getState().applyPreset('vhs', [newDeband(), newSharpen()]);

    expect(workspace.getState()).toMatchObject({
      preset: 'vhs',
      opened: ['deband'],
    });
  });
});

describe('the options unfolded', () => {
  it('open from their chevron, and close the same way', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });

    workspace.getState().toggleOpen('deband');
    workspace.getState().toggleOpen('grain');

    expect(workspace.getState().opened).toEqual(['deband', 'grain']);

    workspace.getState().toggleOpen('deband');

    expect(workspace.getState().opened).toEqual(['grain']);
  });
});

describe('a job taken back into the editor', () => {
  it('brings back only the options, in the order the video goes through them', async () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });
    const legacy: RestoreStep = {
      id: '33333333-3333-4333-8333-333333333333',
      kind: 'restore',
      model: 'drunet',
      numStreams: 4,
      deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
      temporal: { enabled: false, thsad: 400, blockSize: 16 },
      denoiseML: { enabled: true, sigma: 15 },
      spatial: { enabled: false, sigma: 2, blockSize: 16 },
      sharpen: { enabled: false, strength: 0.4 },
      grain: { enabled: false, strength: 4, seed: 1 },
    };
    const settings = defaultAppSettings;
    const upscaled = newUpscale('enlarger', settings, 1080);
    const smoothed = { ...newInterpolate('smoother', settings), id: legacy.id };

    await workspace.getState().load({
      id: '00000000-0000-4000-8000-00000000000a',
      inputPath: 'C:/v/clip.mp4',
      output: {
        directory: null,
        container: 'mkv',
        videoCodec: 'auto',
        quality: 18,
        hardwareEncoder: true,
      },
      steps: [legacy, smoothed, upscaled],
      createdAt: 1,
    });

    // A step the list cannot show as an option is not brought back: nothing runs unseen.
    expect(workspace.getState().steps.map((step) => step.kind)).toEqual(['upscale', 'interpolate']);
    expect(workspace.getState().steps[1]).toMatchObject({ model: 'smoother' });
    // What the chain does is in sight at once, as it is when a preset is loaded.
    expect(workspace.getState().opened).toEqual(['upscale']);
  });
});
