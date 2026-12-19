import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SpatialPanel } from '../../../src/renderer/features/workspace/inspector/options/SpatialPanel';
import { newSpatial } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newSpatial()] });
  }

  render(
    <MessagesProvider locale="es">
      <SpatialPanel />
    </MessagesProvider>,
  );
}

describe('SpatialPanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  it('folds how gentle the second pass is under Advanced', () => {
    show(false);

    expect(screen.queryByRole('spinbutton', { name: 'Intensidad' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('spinbutton', { name: 'Intensidad' })).toBeTruthy();
    expect(screen.queryByText('Suavizar ruido residual')).toBeNull(); // the row already says it
  });

  it('changes the strength and the block size of the option in the chain', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Intensidad' }), {
      target: { value: '3.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: '8' }));

    expect(workspaceStore.getState().steps[0]).toMatchObject({
      kind: 'spatial',
      sigma: 3.5,
      blockSize: 8,
    });
  });

  it('shows the values the option will start from, disabled, while it is off', () => {
    show(false);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    const strength = screen.getByRole('spinbutton', { name: 'Intensidad' }) as HTMLInputElement;

    expect(strength.value).toBe('2');
    expect(strength.disabled).toBe(true);
  });
});
