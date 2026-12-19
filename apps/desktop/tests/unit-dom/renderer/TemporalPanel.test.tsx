import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TemporalPanel } from '../../../src/renderer/features/workspace/inspector/options/TemporalPanel';
import { newTemporal } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newTemporal()] });
  }

  render(
    <MessagesProvider locale="es">
      <TemporalPanel />
    </MessagesProvider>,
  );
}

describe('TemporalPanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  it('folds what the flicker fix forgives as movement under Advanced', () => {
    show(false);

    expect(screen.queryByRole('spinbutton', { name: 'Umbral de movimiento' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('spinbutton', { name: 'Umbral de movimiento' })).toBeTruthy();
  });

  it('changes the motion threshold and the block size of the option in the chain', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Umbral de movimiento' }), {
      target: { value: '600' },
    });
    fireEvent.click(screen.getByRole('button', { name: '32' }));

    expect(workspaceStore.getState().steps[0]).toMatchObject({
      kind: 'temporal',
      thsad: 600,
      blockSize: 32,
    });
  });

  it('keeps its controls from moving while the option is off', () => {
    show(false);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(
      (screen.getByRole('spinbutton', { name: 'Umbral de movimiento' }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: '32' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
