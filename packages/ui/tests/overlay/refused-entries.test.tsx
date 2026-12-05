import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Menu } from '../../src/components/overlay/Menu';
import { Select } from '../../src/components/overlay/Select';

const TOO_SMALL = 'The video is already this size or larger';

const SIZES = [
  { value: '720', label: '720p', hint: TOO_SMALL, disabled: true },
  { value: '1080', label: '1080p', hint: TOO_SMALL, disabled: true },
  { value: '1440', label: '2K', hint: '2560×1440', disabled: false },
  { value: '2160', label: '4K', hint: '3840×2160', disabled: false },
];

function entry(role: 'option' | 'menuitem', label: string): HTMLElement {
  return screen.getByRole(role, { name: new RegExp(`^${label}`) });
}

function isOff(option: HTMLElement): boolean {
  return option instanceof HTMLButtonElement && option.disabled;
}

function focused(): Element | null {
  return document.activeElement;
}

describe('a choice that is shown but refused', () => {
  afterEach(cleanup);

  beforeAll(() => {
    // jsdom has no top layer: for the test, a popup that opens stops being a closed popover.
    HTMLElement.prototype.showPopover = function show(this: HTMLElement) {
      this.removeAttribute('popover');
    };

    HTMLElement.prototype.hidePopover = function hide(this: HTMLElement) {
      this.setAttribute('popover', 'manual');
    };
  });

  it('is named as disabled, with its reason said under it', () => {
    render(<Select label="Output size" options={SIZES} value="1440" onChange={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Output size' }));

    expect(isOff(entry('option', '720p'))).toBe(true);
    expect(isOff(entry('option', '1080p'))).toBe(true);
    expect(isOff(entry('option', '2K'))).toBe(false);
    expect(screen.getAllByText(TOO_SMALL)).toHaveLength(2);
  });

  it('is never taken, by the pointer or by the keys that walk the list', () => {
    const onChange = vi.fn();
    render(<Select label="Output size" options={SIZES} value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Output size' }));
    const twoK = entry('option', '2K');

    expect(focused()).toBe(twoK);
    fireEvent.keyDown(twoK, { key: 'ArrowUp' });
    expect(focused()).toBe(twoK);
    fireEvent.keyDown(twoK, { key: 'Home' });
    expect(focused()).toBe(twoK);

    fireEvent.click(entry('option', '1080p'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(twoK, { key: 'ArrowDown' });
    fireEvent.click(entry('option', '4K'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2160');
  });

  it('is the same among the actions of a menu', () => {
    const onSelect = vi.fn();
    render(
      <Menu
        label="Add"
        look="add"
        options={[
          { value: 'upscale', label: 'Enlarge', hint: 'Already at 4K', disabled: true },
          { value: 'interpolate', label: 'Smooth motion' },
        ]}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const smooth = entry('menuitem', 'Smooth motion');

    expect(isOff(entry('menuitem', 'Enlarge'))).toBe(true);
    expect(screen.getByText('Already at 4K')).toBeTruthy();
    expect(focused()).toBe(smooth);

    fireEvent.click(entry('menuitem', 'Enlarge'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('takes nothing from a list where every choice is refused, and pulls no focus into it', () => {
    const onChange = vi.fn();
    const onlyRefused = SIZES.slice(0, 1);

    render(<Select label="Output size" options={onlyRefused} value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Output size' }));

    expect(isOff(entry('option', '720p'))).toBe(true);
    expect(focused()?.closest('[role="listbox"]')).toBeNull();

    fireEvent.click(entry('option', '720p'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
