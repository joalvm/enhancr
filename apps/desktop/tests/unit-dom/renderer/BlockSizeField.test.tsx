import { MessagesProvider } from '@i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BlockSizeField } from '../../../src/renderer/features/workspace/inspector/options/BlockSizeField';

type BlockSize = 8 | 16 | 32;

function show(value: BlockSize, disabled: boolean, change: (value: BlockSize) => void): void {
  render(
    <MessagesProvider locale="es">
      <BlockSizeField value={value} disabled={disabled} onChange={change} />
    </MessagesProvider>,
  );
}

describe('BlockSizeField', () => {
  afterEach(cleanup);

  it('shows the size the fix compares now, as three choices', () => {
    show(16, false, () => undefined);

    expect(screen.getByRole('button', { name: '16' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '8' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('hands back the size chosen, as the contract names it', () => {
    let chosen: BlockSize | null = null;
    show(16, false, (value) => {
      chosen = value;
    });

    fireEvent.click(screen.getByRole('button', { name: '32' }));

    expect(chosen).toBe(32);
  });

  it('keeps every choice from moving while it is disabled', () => {
    show(16, true, () => undefined);

    expect((screen.getByRole('button', { name: '8' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '32' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
