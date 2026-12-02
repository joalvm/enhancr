import { ChevronDown, Plus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { cn } from './cn';
import { usePopup } from './hooks/use-popup';
import type { SelectOption } from './lib/select-groups';
import { Popup } from './Popup';
import { PopupMenu } from './PopupMenu';

type MenuProps = {
  /** What the choices add, as the button and the list are named. */
  label: string;
  options: readonly SelectOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
};

const TRIGGER =
  'popup-anchor flex h-control w-full min-w-0 items-center justify-center gap-1.5 rounded-sm border border-dashed border-hairline-strong px-2 text-xs font-emphasis text-secondary transition-colors duration-100 hover:border-hairline-strong hover:bg-surface-hover hover:text-primary disabled:opacity-40';

const ITEM =
  'flex min-h-control w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-primary transition-colors duration-100 hover:bg-surface-active focus-visible:bg-surface-active';

/** A button that opens a short list of things to add. The list closes on a choice, on Escape, and on a click anywhere else. */
export function Menu({ label, options, onSelect, disabled }: MenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const { list, onKeyDown } = usePopup({ open, anchor: trigger, close });

  const take = (value: string) => {
    setOpen(false);
    trigger.current?.focus();
    onSelect(value);
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-part="menu"
        data-open={open}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className={TRIGGER}
      >
        <Plus aria-hidden="true" size={13} strokeWidth={1.75} />
        {label}
        <ChevronDown
          aria-hidden="true"
          size={12}
          strokeWidth={1.5}
          className={cn(
            'shrink-0 text-muted transition-transform duration-100',
            open && 'rotate-180',
          )}
        />
      </button>
      <Popup open={open} enter="first">
        <PopupMenu ref={list} label={label} onKeyDown={onKeyDown}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              data-option
              data-label={option.label}
              onClick={() => take(option.value)}
              className={ITEM}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{option.label}</span>
                {option.hint === undefined ? null : (
                  <span className="block text-xs text-secondary">{option.hint}</span>
                )}
              </span>
            </button>
          ))}
        </PopupMenu>
      </Popup>
    </>
  );
}
