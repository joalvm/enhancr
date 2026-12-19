import type { InterpolateStep, ModelInfo } from '@contracts';
import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { InterpolatePanel } from '../../../src/renderer/features/workspace/inspector/options/InterpolatePanel';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';
import { modelsStore } from '../../../src/renderer/shell/models-store';

function model(id: string): ModelInfo {
  return {
    id,
    name: id,
    category: 'interpolate',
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

const STEP: InterpolateStep = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'interpolate',
  model: 'smoother',
  multiplier: 2,
  sceneDetection: true,
  sceneThreshold: 0.18,
  numStreams: 4,
};

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [{ ...STEP }] });
  }

  render(
    <MessagesProvider locale="es">
      <InterpolatePanel />
    </MessagesProvider>,
  );
}

describe('InterpolatePanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  beforeAll(() => {
    modelsStore.setState({ catalog: [model('smoother')] });
  });

  it('puts the frame rates in sight, and the model with the cut sensitivity under Advanced', () => {
    show(true);

    expect(screen.getByRole('button', { name: '×2' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Modelo de IA' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('button', { name: 'Modelo de IA' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: 'Sensibilidad de corte' })).toBeTruthy();
  });

  it('changes the factor and the scene cuts of the option in the chain', () => {
    show(true);

    fireEvent.click(screen.getByRole('button', { name: '×4' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Respetar cortes de escena' }));

    expect(workspaceStore.getState().steps[0]).toMatchObject({
      kind: 'interpolate',
      multiplier: 4,
      sceneDetection: false,
    });
  });

  it('hides the cut sensitivity while the cuts are not kept apart', () => {
    workspaceStore.setState({ steps: [{ ...STEP, sceneDetection: false }] });
    render(
      <MessagesProvider locale="es">
        <InterpolatePanel />
      </MessagesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.queryByRole('spinbutton', { name: 'Sensibilidad de corte' })).toBeNull();
  });

  it('shows the values the option will start from, disabled, while it is off', () => {
    show(false);

    expect((screen.getByRole('button', { name: '×2' }) as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('switch', { name: 'Respetar cortes de escena' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
