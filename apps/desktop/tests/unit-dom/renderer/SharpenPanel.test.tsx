import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SharpenPanel } from '../../../src/renderer/features/workspace/inspector/options/SharpenPanel';
import { newSharpen } from '../../../src/renderer/features/workspace/lib/steps';
import { workspaceStore } from '../../../src/renderer/features/workspace/workspace-store';

function show(withStep: boolean): void {
  if (withStep) {
    workspaceStore.setState({ steps: [newSharpen()] });
  }

  render(
    <MessagesProvider locale="es">
      <SharpenPanel />
    </MessagesProvider>,
  );
}

describe('SharpenPanel', () => {
  afterEach(() => {
    cleanup();
    workspaceStore.setState({ steps: [], opened: [], preset: null });
  });

  it('keeps how much is focused in sight, the whole range under Advanced', () => {
    show(true);

    expect((screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement).value).toBe(
      '0.4',
    );

    fireEvent.click(screen.getByRole('button', { name: /Avanzado/ }));

    expect(screen.getByRole('spinbutton', { name: 'Intensidad' })).toBeTruthy();
    expect(screen.queryByText('Enfocar')).toBeNull(); // the row already says it
  });

  it('changes how much the option in the chain focuses', () => {
    show(true);

    fireEvent.change(screen.getByRole('slider', { name: 'Intensidad' }), {
      target: { value: '0.65' },
    });

    expect(workspaceStore.getState().steps[0]).toMatchObject({ kind: 'sharpen', strength: 0.65 });
  });

  it('shows where it starts from, disabled, while the option is off', () => {
    show(false);

    const slider = screen.getByRole('slider', { name: 'Intensidad' }) as HTMLInputElement;

    expect(slider.value).toBe('0.4');
    expect(slider.disabled).toBe(true);
  });
});
