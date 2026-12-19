import type { ModelInfo, VideoProbe } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { OptionsList } from '../../../src/renderer/features/workspace/inspector/options/OptionsList';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string, category: ModelInfo['category']): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale: 2,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

const CATALOG = [
  model('debander', 'restore'),
  model('denoiser', 'restore'),
  model('enlarger', 'upscale'),
  model('smoother', 'interpolate'),
];

const PROBE: VideoProbe = {
  path: 'C:/v/clip.mp4',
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

const NAMES = [
  'Suavizar bandas de color',
  'Reducir parpadeo',
  'Quitar ruido',
  'Suavizar ruido residual',
  'Aumentar resolución',
  'Enfocar',
  'Añadir grano de cine',
  'Suavizar movimiento',
];

function show(): void {
  render(
    <MessagesProvider locale="es">
      <OptionsList />
    </MessagesProvider>,
  );
}

describe('OptionsList', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], opened: [], preset: null });
    modelsStore.setState({ catalog: CATALOG });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: CATALOG });
  });

  it('shows the eight options in the order the video goes through them', () => {
    show();

    const switches = screen.getAllByRole('switch');

    expect(switches.map((row) => row.getAttribute('aria-label'))).toEqual(NAMES);
    expect(switches.map((row) => row.getAttribute('aria-checked'))).toEqual(Array(8).fill('false'));
  });

  it('turns an option on without a video, straight from its starting values', () => {
    show();

    fireEvent.click(screen.getByRole('switch', { name: 'Reducir parpadeo' }));

    expect(workspaceStore.getState().steps.map((step) => step.kind)).toEqual(['temporal']);
    expect(
      screen.getByRole('switch', { name: 'Reducir parpadeo' }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('turns an option back off by taking it out of the chain', () => {
    show();
    fireEvent.click(screen.getByRole('switch', { name: 'Enfocar' }));

    fireEvent.click(screen.getByRole('switch', { name: 'Enfocar' }));

    expect(workspaceStore.getState().steps).toEqual([]);
  });

  it('starts an upscale at the size its model makes of the video, as it does with a video read', () => {
    workspaceStore.setState({
      source: 'C:/v/clip.mp4',
      probe: {
        ...PROBE,
        path: 'C:/v/clip.mp4',
        width: 854,
        height: 480,
        fps: 24,
        fpsNum: 24,
        frameCount: 1422,
      },
    });
    show();

    fireEvent.click(screen.getByRole('switch', { name: 'Aumentar resolución' }));

    // Twice 480p is 960p: the nearest size offered, not the largest there is.
    expect(workspaceStore.getState().steps[0]).toMatchObject({ kind: 'upscale', size: 1080 });
  });

  it('keeps an option off when no model can run it', () => {
    modelsStore.setState({ catalog: [] });
    show();

    fireEvent.click(screen.getByRole('switch', { name: 'Aumentar resolución' }));

    expect(workspaceStore.getState().steps).toEqual([]);
    modelsStore.setState({ catalog: CATALOG });
  });
});
