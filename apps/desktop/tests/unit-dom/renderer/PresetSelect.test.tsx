import type { ModelInfo, VideoProbe } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PresetSelect } from '../../../src/renderer/features/workspace/inspector/header/PresetSelect';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string, category: ModelInfo['category'], scale: number | null): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

const CATALOG = [model('live-2x', 'upscale', 2), model('rife', 'interpolate', null)];

function video(width: number, height: number): VideoProbe {
  return {
    path: `C:/v/${String(width)}.mp4`,
    width,
    height,
    fps: 24,
    fpsNum: 24,
    fpsDen: 1,
    durationSeconds: 2,
    frameCount: 48,
    pixFmt: 'yuv420p',
    bitDepth: 8,
    sizeBytes: 1_300_000,
    streams: [],
  };
}

const FULL_HD = video(1920, 1080);
const FOUR_K = video(3840, 2160);

function show(): HTMLElement {
  render(
    <MessagesProvider locale="es">
      <PresetSelect />
    </MessagesProvider>,
  );

  return screen.getByRole('button', { name: 'Preajuste' });
}

function option(label: RegExp): HTMLButtonElement {
  return screen.getByRole('option', { name: label }) as HTMLButtonElement;
}

describe('PresetSelect', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ probe: null, source: null, steps: [], preset: null });
  });

  beforeAll(() => {
    // jsdom has no top layer: for the test, a popup that opens stops being a closed popover.
    HTMLElement.prototype.showPopover = function show(this: HTMLElement) {
      this.removeAttribute('popover');
    };

    modelsStore.setState({ catalog: CATALOG });
  });

  it('stands a video arriving on the stage without the interface running out of updates', () => {
    show();
    workspaceStore.setState({ probe: FULL_HD, source: FULL_HD.path });

    expect(screen.getByRole('button', { name: 'Preajuste' })).toBeTruthy();
  });

  it('shows the presets a 4K video has no use for, blocked and with the reason', () => {
    workspaceStore.setState({ probe: FOUR_K, source: FOUR_K.path });
    fireEvent.click(show());

    expect(option(/^Ampliar a 4K/).disabled).toBe(true);
    expect(screen.getByText('Este video ya está en 4K o más')).toBeTruthy();
    expect(option(/^Movimiento más fluido/).disabled).toBe(false);
  });

  it('names the preset the chain came from, and nothing before it', () => {
    // The header row is «Mejoras · N pasos · preset»: with a word before the name the row does not
    // fit the inspector, in either density.
    workspaceStore.setState({ probe: FULL_HD, source: FULL_HD.path, preset: 'vhs' });

    expect(show().textContent).toBe('Restaurar video antiguo');
  });
});
