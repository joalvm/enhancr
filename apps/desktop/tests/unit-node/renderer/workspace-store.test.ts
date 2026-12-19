import type { JobStep, VideoProbe } from '@contracts';
import { describe, expect, it } from 'vitest';
import { newRestore, withMode } from '../../../src/renderer/features/workspace/lib/steps';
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
  it('refuses a chain with no video, and one with no step, without asking the main process', async () => {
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

  it('refuses a clean-up step that has nothing switched on, without asking the main process', async () => {
    const asked: unknown[] = [];
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async (spec) => {
        asked.push(spec);

        return undefined;
      },
    });
    const idle = { ...newRestore('drunet'), denoiseML: { enabled: false, sigma: 15 } };

    await workspace.getState().open('C:/v/clip.mp4');
    workspace.getState().add(idle);

    expect(await workspace.getState().submit(false)).toBe(false);

    workspace
      .getState()
      .patch(idle.id, (step) =>
        step.kind === 'restore' ? withMode(step, 'sharpen', { enabled: true }) : step,
      );

    expect(await workspace.getState().submit(false)).toBe(true);
    expect(asked).toHaveLength(1);
  });

  it('hands over the video, the chain in order and the output as one job', async () => {
    const asked: unknown[] = [];
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async (spec) => {
        asked.push(spec);

        return undefined;
      },
    });
    const first = {
      id: '11111111-1111-4111-8111-111111111111',
      kind: 'upscale',
      model: 'm',
      tiling: false,
      numStreams: 4,
    } satisfies JobStep;
    const second = {
      id: '22222222-2222-4222-8222-222222222222',
      kind: 'interpolate',
      model: 'r',
      multiplier: 2,
      sceneDetection: false,
      sceneThreshold: 0.2,
      numStreams: 4,
    } satisfies JobStep;

    await workspace.getState().open('C:/v/clip.mp4');
    workspace.getState().setOutput((output) => ({ ...output, container: 'mp4' }));
    workspace.getState().add(first);
    workspace.getState().add(second);
    workspace.getState().move(second.id, -1);

    expect(await workspace.getState().submit(false)).toBe(true);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      inputPath: 'C:/v/clip.mp4',
      output: { container: 'mp4' },
      steps: [second, first],
    });
  });
});

describe('a step switched off', () => {
  it('stays in the chain but is left out of the job, and the queue is told to start', async () => {
    const asked: { spec: unknown; start: boolean }[] = [];
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async (spec, start) => {
        asked.push({ spec, start });

        return undefined;
      },
    });
    const kept = newRestore('drunet');
    const left = { ...newRestore('drunet'), id: '33333333-3333-4333-8333-333333333333' };

    await workspace.getState().open('C:/v/clip.mp4');
    workspace.getState().add(kept);
    workspace.getState().add(left);
    workspace.getState().setOn(left.id, false);

    expect(await workspace.getState().submit(true)).toBe(true);
    expect(workspace.getState().steps).toHaveLength(2);
    expect(asked).toEqual([{ spec: expect.objectContaining({ steps: [kept] }), start: true }]);
  });
});

describe('a preset', () => {
  it('replaces the chain and is named until anything in it changes', () => {
    const workspace = workspaceOf({
      probe: async (path) => probeOf(path),
      createJob: async () => undefined,
    });
    const step = newRestore('drunet');

    workspace.getState().applyPreset('vhs', [step]);

    expect(workspace.getState()).toMatchObject({ preset: 'vhs', steps: [step] });

    workspace
      .getState()
      .patch(step.id, (current) => withMode(current, 'sharpen', { enabled: true }));

    expect(workspace.getState().preset).toBeNull();
  });
});
