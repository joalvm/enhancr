import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GrainPanel } from '../../../src/renderer/features/workspace/inspector/options/GrainPanel';
import { newGrain } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newGrain()] });
  }

  render(
    <MessagesProvider locale="es">
      <GrainPanel />
    </MessagesProvider>,
  );
}

describe('GrainPanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  it('keeps how much texture comes back in sight, the seed of the pattern under Advanced', () => {
    show(true);

    expect((screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement).value).toBe(
      '4',
    );
    expect(screen.queryByRole('spinbutton', { name: 'Semilla de grano' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('spinbutton', { name: 'Semilla de grano' })).toBeTruthy();
    expect(screen.queryByText('Añadir grano de cine')).toBeNull(); // the row already says it
  });

  it('changes the strength and the seed of the option in the chain', () => {
    show(true);
    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    fireEvent.change(screen.getByRole('slider', { name: 'Intensidad' }), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Semilla de grano' }), {
      target: { value: '7' },
    });

    expect(workspaceStore.getState().steps[0]).toMatchObject({
      kind: 'grain',
      strength: 9,
      seed: 7,
    });
  });

  it('shows the values the option will start from, disabled, while it is off', () => {
    show(false);

    const slider = screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement;

    expect(slider.value).toBe('4');
    expect(slider.disabled).toBe(true);
  });
});
