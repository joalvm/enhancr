import { defaultAppSettings, type ModelInfo } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DenoisePanel } from '../../../src/renderer/features/workspace/inspector/options/DenoisePanel';
import { newDenoise } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string): ModelInfo {
  return {
    id,
    name: id,
    category: 'restore',
    use: null,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale: null,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newDenoise('dpir', defaultAppSettings)] });
  }

  render(
    <MessagesProvider locale="es">
      <DenoisePanel />
    </MessagesProvider>,
  );
}

describe('DenoisePanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: [model('dpir')] });
  });

  it('puts how hard the denoiser works in sight, and its model under Advanced', () => {
    show(true);

    expect((screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement).value).toBe(
      '15',
    );
    expect(screen.queryByRole('button', { name: 'Modelo de IA' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('button', { name: 'Modelo de IA' })).toBeTruthy();
    expect(screen.queryByText('Quitar ruido')).toBeNull(); // the row already says it
  });

  it('changes the strength of the option in the chain', () => {
    show(true);

    fireEvent.change(screen.getByRole('slider', { name: 'Intensidad' }), {
      target: { value: '30' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    const level = screen.getByRole('spinbutton', { name: 'Nivel de ruido' }) as HTMLInputElement;

    expect(level.disabled).toBe(false);
    fireEvent.change(level, { target: { value: '42' } });

    expect(workspaceStore.getState().steps[0]).toMatchObject({ kind: 'denoise', sigma: 42 });
  });

  it('keeps every control from moving while the option is off', () => {
    show(false);

    expect((screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement).disabled).toBe(
      true,
    );

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(
      (screen.getByRole('button', { name: 'Modelo de IA' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('spinbutton', { name: 'Nivel de ruido' }) as HTMLInputElement).disabled,
    ).toBe(true);
  });
});
