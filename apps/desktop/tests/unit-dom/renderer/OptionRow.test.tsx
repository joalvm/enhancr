import { defaultAppSettings, type ModelInfo, type VideoProbe } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { OptionRow } from '../../../src/renderer/features/workspace/inspector/options/OptionRow';
import { newUpscale } from '../../../src/renderer/features/workspace/lib/steps';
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

const CATALOG = [model('denoiser', 'restore'), model('enlarger', 'upscale')];

const PROBE_4K: VideoProbe = {
  path: 'C:/v/clip.mp4',
  width: 3840,
  height: 2160,
  fps: 24,
  fpsNum: 24,
  fpsDen: 1,
  durationSeconds: 60,
  frameCount: 1440,
  pixFmt: 'yuv420p',
  bitDepth: 8,
  sizeBytes: 12_900_000,
  streams: [],
};

function show(kind: Parameters<typeof OptionRow>[0]['kind']): void {
  render(
    <MessagesProvider locale="es">
      <OptionRow kind={kind} />
    </MessagesProvider>,
  );
}

/** The option row on the stage; fails naming the part when it is not there. */
function rowOf(): Element {
  const row = document.querySelector('[data-part="option-row"]');

  if (row === null) {
    throw new Error('the option row is not on the screen');
  }

  return row;
}

describe('OptionRow', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], opened: [], preset: null });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: CATALOG });
  });

  it('says what the option is for beside its name', () => {
    show('deband');

    expect(screen.getByText('Suaviza los degradados con bandas')).toBeTruthy();
  });

  it('unfolds its settings from the chevron at the end of the row, in both states', () => {
    show('upscale');
    const disclosure = screen.getByRole('button', { name: /Aumentar resolución/ });

    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Tamaño de salida')).toBeNull();

    fireEvent.click(disclosure);

    expect(disclosure.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Tamaño de salida')).toBeTruthy();
  });

  it('shows the values the option will start from, disabled, while it is off', () => {
    show('denoise');
    fireEvent.click(screen.getByRole('button', { name: /Quitar ruido/ }));

    const slider = screen.getByRole('slider', { name: 'Intensidad' });

    expect((slider as HTMLInputElement).value).toBe('15');
    expect((slider as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(
      (screen.getByRole('button', { name: 'Modelo de IA' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('keeps a folded row from holding a body', () => {
    show('grain');

    expect(screen.queryByRole('slider', { name: 'Intensidad' })).toBeNull();
  });
});

describe('an option that does not serve this video', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], opened: [], preset: null });
    modelsStore.setState({ catalog: CATALOG, builds: {} });
  });

  it('tells its reason in place of what it is for, with the switch out of reach, and marks the row', () => {
    workspaceStore.setState({ source: PROBE_4K.path, probe: PROBE_4K });
    show('upscale');

    expect(screen.queryByText('Hace la imagen más grande y nítida')).toBeNull();
    expect(screen.getByText('Este video ya está en 4K o más')).toBeTruthy();
    // Greyed like what cannot be picked; the reason itself stays legible.
    expect(screen.getByText('Aumentar resolución').className).toContain('text-disabled');
    expect(screen.getByText('Este video ya está en 4K o más').className).toContain(
      'text-secondary',
    );
    expect(
      (screen.getByRole('switch', { name: 'Aumentar resolución' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(rowOf().getAttribute('data-blocked')).toBe('true');
  });

  it('leaves the same option alone while it is on', () => {
    workspaceStore.setState({
      source: PROBE_4K.path,
      probe: PROBE_4K,
      steps: [newUpscale('enlarger', defaultAppSettings, 2160)],
    });
    show('upscale');

    expect(screen.getByText('Hace la imagen más grande y nítida')).toBeTruthy();
    expect(
      (screen.getByRole('switch', { name: 'Aumentar resolución' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(rowOf().getAttribute('data-blocked')).toBe('false');
  });

  it('blocks nothing while the video is not read', () => {
    show('upscale');

    expect(screen.getByText('Hace la imagen más grande y nítida')).toBeTruthy();
    expect(
      (screen.getByRole('switch', { name: 'Aumentar resolución' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(rowOf().getAttribute('data-blocked')).toBe('false');
  });

  it('tells the missing model even without a video', () => {
    modelsStore.setState({ catalog: [model('denoiser', 'restore')], builds: {} });
    show('upscale');

    expect(screen.queryByText('Hace la imagen más grande y nítida')).toBeNull();
    expect(screen.getByText('Falta un modelo para esta mejora')).toBeTruthy();
    expect(
      (screen.getByRole('switch', { name: 'Aumentar resolución' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('still unfolds the settings of a blocked row', () => {
    workspaceStore.setState({ source: PROBE_4K.path, probe: PROBE_4K });
    show('upscale');
    fireEvent.click(screen.getByRole('button', { name: /Aumentar resolución/ }));

    expect(screen.getByText('Tamaño de salida')).toBeTruthy();
  });
});
