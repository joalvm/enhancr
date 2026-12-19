import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DebandPanel } from '../../../src/renderer/features/workspace/inspector/options/DebandPanel';
import { newDeband } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newDeband()] });
  }

  render(
    <MessagesProvider locale="es">
      <DebandPanel />
    </MessagesProvider>,
  );
}

describe('DebandPanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  it('folds the numbers of the banding fix under Advanced', () => {
    show(false);

    expect(screen.queryByRole('spinbutton', { name: 'Radio de bandas' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('spinbutton', { name: 'Radio de bandas' })).toBeTruthy();
    expect(screen.queryByText('Suavizar bandas de color')).toBeNull(); // the row already says it
  });

  it('shows the values the option will start from, disabled, while it is off', () => {
    show(false);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    const radius = screen.getByRole('spinbutton', { name: 'Radio de bandas' }) as HTMLInputElement;

    expect(radius.value).toBe('15');
    expect(radius.disabled).toBe(true);
  });

  it('changes the banding numbers of the option in the chain', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Radio de bandas' }), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Umbral de color' }), {
      target: { value: '48' },
    });

    expect(workspaceStore.getState().steps[0]).toMatchObject({
      kind: 'deband',
      range: 30,
      cb: 48,
      cr: 48,
    });
  });
});
