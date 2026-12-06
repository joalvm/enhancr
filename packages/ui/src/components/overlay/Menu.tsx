import { cva, type VariantProps } from 'class-variance-authority';
import { GripVertical, MoreHorizontal, Plus } from 'lucide-react';
import { type PointerEvent, useCallback, useRef, useState } from 'react';
import { usePopup } from '../../hooks/use-popup';
import { cn } from '../../lib/cn';
import type { SelectOption } from '../../lib/select-groups';
import { Popup } from './Popup';
import { PopupMenu } from './PopupMenu';

const triggerVariants = cva(
  'popup-anchor flex shrink-0 items-center justify-center transition-colors duration-100 disabled:opacity-40',
  {
    variants: {
      look: {
        // Adds something: the whole width, dashed, with its name.
        add: 'h-9.5 w-full gap-1.5 rounded-md border border-dashed border-hairline-selected text-xs text-secondary hover:bg-surface-hover hover:text-primary',
        // More of what can be done to the thing it sits on.
        more: 'h-control-sm rounded-sm px-1.5 text-secondary hover:bg-surface-hover hover:text-primary',
        // The handle a card is dragged by; a click opens what else can be done to it.
        grip: 'h-6 w-3.5 cursor-grab rounded-xs text-disabled hover:text-secondary active:cursor-grabbing',
      },
    },
    defaultVariants: {
      look: 'add',
    },
  },
);

const ITEM =
  'flex min-h-control w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-primary transition-colors duration-100 enabled:hover:bg-surface-active enabled:focus-visible:bg-surface-active disabled:cursor-not-allowed disabled:text-disabled';

type MenuProps = VariantProps<typeof triggerVariants> & {
  /** What the choices are about, as the button and the list are named. */
  label: string;
  options: readonly SelectOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
  /** The pointer went down on the trigger — where a drag by the handle starts. */
  onGrab?: (event: PointerEvent<HTMLButtonElement>) => void;
};

/** A button that opens a short list of actions. */
export function Menu({ label, options, look, onSelect, disabled, onGrab }: MenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const { list, onKeyDown } = usePopup({ open, anchor: trigger, close });
  const shown = look ?? 'add';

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
        data-look={shown}
        data-open={open}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onPointerDown={onGrab}
        onClick={() => setOpen(!open)}
        className={cn(triggerVariants({ look }))}
      >
        {shown === 'add' ? (
          <>
            <Plus aria-hidden="true" size={14} strokeWidth={2} />
            {label}
          </>
        ) : null}
        {shown === 'more' ? <MoreHorizontal aria-hidden="true" size={14} strokeWidth={2} /> : null}
        {shown === 'grip' ? <GripVertical aria-hidden="true" size={14} strokeWidth={2} /> : null}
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
              disabled={option.disabled}
              onClick={() => take(option.value)}
              className={ITEM}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{option.label}</span>
                {option.hint === undefined ? null : (
                  <span className="block text-xs text-muted">{option.hint}</span>
                )}
              </span>
            </button>
          ))}
        </PopupMenu>
      </Popup>
    </>
  );
}
