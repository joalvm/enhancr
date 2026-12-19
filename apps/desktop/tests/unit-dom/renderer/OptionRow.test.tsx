import type { ModelInfo } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { OptionRow } from '../../../src/renderer/features/workspace/inspector/options/OptionRow';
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

function show(kind: Parameters<typeof OptionRow>[0]['kind']): void {
  render(
    <MessagesProvider locale="es">
      <OptionRow kind={kind} />
    </MessagesProvider>,
  );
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
