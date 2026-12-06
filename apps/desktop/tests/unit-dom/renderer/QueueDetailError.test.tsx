import type { JobState, JobStep, RendererApi } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueueDetailError } from '../../../src/renderer/features/queue/detail/QueueDetailError';

const INVOKE = vi.fn<RendererApi['invoke']>(async () => ({ ok: true, data: null }));

const SMOOTH: JobStep = {
  id: '10000000-0000-4000-8000-000000000001',
  kind: 'interpolate',
  model: 'rife-4.26',
  multiplier: 2,
  sceneDetection: false,
  sceneThreshold: 0.18,
  numStreams: 4,
};
const ENLARGE: JobStep = {
  id: '20000000-0000-4000-8000-000000000001',
  kind: 'upscale',
  model: '2x-LiveActionV1',
  tiling: false,
  numStreams: 4,
};
const ENLARGE_IN_TILES: JobStep = { ...ENLARGE, tiling: true };

function aFailedJob(steps: JobStep[], errorCode: JobState['errorCode'] = 'gpu-memory'): JobState {
  return {
    spec: {
      id: '00000000-0000-4000-8000-00000000000a',
      inputPath: 'C:/videos/clip.mp4',
      output: {
        directory: null,
        container: 'mkv',
        videoCodec: 'auto',
        quality: 18,
        hardwareEncoder: true,
      },
      steps,
      createdAt: 1,
    },
    status: 'failed',
    stage: null,
    progress: 0,
    fps: null,
    etaSeconds: null,
    currentFrame: null,
    totalFrames: null,
    error: 'the GPU ran out of memory — VSPipe exited with code 1',
    errorCode,
    startedAt: 1,
    finishedAt: 2,
    outputPath: null,
    outputBytes: null,
  };
}

function show(job: JobState): void {
  render(
    <MessagesProvider locale="es">
      <QueueDetailError job={job} />
    </MessagesProvider>,
  );
}

function retryInTiles(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Reintentar por bloques' });
}

describe('QueueDetailError', () => {
  beforeEach(() => {
    INVOKE.mockClear();
    window.enhancr = { invoke: INVOKE, onEvent: () => () => undefined, getPathForFile: () => '' };
  });

  afterEach(cleanup);

  it('offers retrying in tiles when the card ran out of memory on an upscale that was not tiled', () => {
    show(aFailedJob([SMOOTH, ENLARGE]));

    expect(screen.getByText(/La tarjeta gráfica se quedó sin memoria/).getAttribute('title')).toBe(
      'the GPU ran out of memory — VSPipe exited with code 1',
    );
    const button = retryInTiles();
    expect(button?.getAttribute('title')).toBe('Más lento, usa menos memoria de vídeo.');

    fireEvent.click(button as HTMLElement);

    expect(INVOKE).toHaveBeenCalledWith({
      type: 'jobs:retry',
      id: '00000000-0000-4000-8000-00000000000a',
      tiled: true,
    });
  });

  it('does not offer it when every upscale already runs in tiles', () => {
    show(aFailedJob([ENLARGE_IN_TILES]));

    expect(retryInTiles()).toBeNull();
  });

  it('does not offer it to a step that cannot be tiled', () => {
    show(aFailedJob([SMOOTH]));

    expect(screen.getByText(/La tarjeta gráfica se quedó sin memoria/)).toBeTruthy();
    expect(retryInTiles()).toBeNull();
  });

  it('does not offer it to a failure tiles would not fix', () => {
    show(aFailedJob([ENLARGE], 'pipeline-failed'));

    expect(screen.getByText('El proceso se detuvo antes de terminar el video.')).toBeTruthy();
    expect(retryInTiles()).toBeNull();
  });

  it('names a disk that ran out of room while saving a pass, and offers no tiles', () => {
    show(aFailedJob([SMOOTH, ENLARGE], 'disk-space'));

    expect(
      screen.getByText(
        'El disco se llenó al guardar una pasada del video. Libera espacio y vuelve a intentarlo.',
      ),
    ).toBeTruthy();
    expect(retryInTiles()).toBeNull();
  });
});
