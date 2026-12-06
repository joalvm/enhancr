import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Select } from '../../src/components/overlay/Select';

const OPTIONS = [{ value: 'vhs', label: 'Restaurar video antiguo' }];

describe('the trigger of a select', () => {
  afterEach(cleanup);

  it('never grows past the box it sits in', () => {
    render(
      <Select
        look="compact"
        label="Preset"
        options={OPTIONS}
        value="vhs"
        onChange={() => undefined}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Preset' });

    // A button is as wide as its content however it is displayed, and text that does not wrap
    // counts in full: without a ceiling the trigger walks out of a row that has no room left,
    // and the row — the whole page — is scrolled to show it. With one, the value is cut with an
    // ellipsis inside the trigger instead.
    expect(trigger.className.split(' ')).toContain('max-w-full');
  });
});
