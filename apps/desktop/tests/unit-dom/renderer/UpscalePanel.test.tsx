import type { ModelInfo, UpscaleStep } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { UpscalePanel } from '../../../src/renderer/features/workspace/inspector/options/UpscalePanel';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string, scale: number | null): ModelInfo {
  return {
    id,
    name: id,
    category: 'upscale',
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

const STEP: UpscaleStep = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'upscale',
  model: 'enlarger-2x',
  size: 2160,
  tiling: false,
  numStreams: 4,
};

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [{ ...STEP }] });
  }

  render(
    <MessagesProvider locale="es">
      <UpscalePanel />
    </MessagesProvider>,
  );
}

describe('UpscalePanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: [model('enlarger-2x', 2)] });
  });

  it('puts the size in sight, and the model with the tiling under Advanced', () => {
    show(true);

    expect(screen.getByRole('button', { name: 'Tamaño de salida' }).textContent).toContain('4K');
    expect(screen.queryByRole('button', { name: 'Modelo de IA' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('button', { name: 'Modelo de IA' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Procesar por bloques' })).toBeTruthy();
  });

  it('works the picture in tiles when asked, and drops the tile size with the tiles', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    fireEvent.click(screen.getByRole('switch', { name: 'Procesar por bloques' }));

    expect(workspaceStore.getState().steps[0]).toMatchObject({ kind: 'upscale', tiling: true });
    expect(screen.getByRole('button', { name: 'Tamaño de bloque' })).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Procesar por bloques' }));

    const saved = workspaceStore.getState().steps.at(0);

    expect(saved).toMatchObject({ kind: 'upscale', tiling: false });
    expect(saved !== undefined && 'tileSize' in saved ? saved.tileSize : undefined).toBeUndefined();
  });

  it('shows where the size starts from, disabled, while the option is off', () => {
    show(false);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(
      (screen.getByRole('button', { name: 'Tamaño de salida' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('switch', { name: 'Procesar por bloques' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
