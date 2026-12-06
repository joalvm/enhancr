import { cva, type VariantProps } from 'class-variance-authority';
import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { usePopup } from '../../hooks/use-popup';
import { cn } from '../../lib/cn';
import { groupsOf, type SelectEntry, type SelectOption } from '../../lib/select-groups';
import { Listbox } from './Listbox';
import { Popup, type PopupEnter } from './Popup';

const triggerVariants = cva(
  [
    // Capped at the box it sits in: a button is as wide as its content however it is displayed, and
    // text that does not wrap counts in full. Without the cap the trigger leaves a row that has no
    // room for it; with it, the value is cut inside the trigger.
    'popup-anchor flex max-w-full min-w-0 items-center gap-1.5 text-left',
    'transition-colors duration-100',
    'disabled:opacity-40',
  ],
  {
    variants: {
      look: {
        field:
          'h-control w-full justify-between rounded-sm border border-hairline-strong bg-field px-2.5 text-sm text-primary hover:bg-surface-hover',
        compact:
          'h-control-sm rounded-sm border border-hairline-strong bg-surface-raised pr-2 pl-2.5 text-xs text-primary hover:bg-surface-hover',
        ghost:
          'h-7.5 rounded-sm pr-2 pl-2.5 text-xs text-secondary hover:bg-surface-hover hover:text-primary',
      },
    },
    defaultVariants: {
      look: 'field',
    },
  },
);

type SelectProps = VariantProps<typeof triggerVariants> & {
  /** Names the choice for assistive technology. */
  label: string;
  /** Said before the chosen value, quieter — `Preset` in `Preset Restore VHS`. */
  caption?: string;
  options: readonly SelectEntry[];
  value: string;
  /** Said while no option is the value — a choice still to be made. */
  placeholder?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

const OPTION =
  'flex min-h-control w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-primary transition-colors duration-100 enabled:hover:bg-surface-active enabled:focus-visible:bg-surface-active aria-selected:font-emphasis disabled:cursor-not-allowed disabled:text-disabled';

const GROUP = 'flex flex-col gap-0.5';

const HEADING = 'mx-2 mt-1 border-t border-hairline pt-2 pb-1 text-xs font-emphasis text-secondary';

type ListState = 'closed' | PopupEnter;

function isOption(entry: SelectEntry): entry is SelectOption {
  return 'value' in entry;
}

/** One choice out of a few, as a closed list that opens on demand over everything else. */
export function Select({
  label,
  caption,
  options,
  value,
  placeholder,
  look,
  onChange,
  disabled,
}: SelectProps) {
  const [list, setList] = useState<ListState>('closed');
  const trigger = useRef<HTMLButtonElement>(null);
  const open = list !== 'closed';
  const close = useCallback(() => setList('closed'), []);
  const { list: element, onKeyDown } = usePopup({
    open,
    anchor: trigger,
    close,
  });
  const chosen = options.filter(isOption).find((option) => option.value === value);
  const groups = groupsOf(options);

  const pick = (next: string) => {
    onChange(next);
    close();
    trigger.current?.focus();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-part="select"
        data-open={open}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setList(open ? 'closed' : 'selected')}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setList(event.key === 'ArrowUp' ? 'last' : 'first');
          }
        }}
        className={cn(triggerVariants({ look }))}
      >
        <span className="flex min-w-0 items-baseline gap-1.5">
          {caption === undefined ? null : <span className="shrink-0 text-muted">{caption}</span>}
          <span className="truncate">{chosen?.label ?? placeholder ?? value}</span>
          {chosen?.tag === undefined ? null : (
            <span className="truncate text-muted">· {chosen.tag}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={12}
          strokeWidth={2}
          className={cn('shrink-0 transition-transform duration-100', open && 'rotate-180')}
        />
      </button>
      <Popup open={open} enter={list === 'closed' ? 'selected' : list}>
        <Listbox ref={element} label={label} onKeyDown={onKeyDown}>
          {groups.map((group) => {
            const items = group.options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                data-option
                data-label={option.label}
                aria-selected={option.value === value}
                disabled={option.disabled}
                onClick={() => pick(option.value)}
                className={OPTION}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate">{option.label}</span>
                    {option.tag === undefined ? null : (
                      <span className="shrink-0 text-xs text-secondary">{option.tag}</span>
                    )}
                  </span>
                  {option.hint === undefined ? null : (
                    <span className="block text-xs text-secondary">{option.hint}</span>
                  )}
                </span>
                {option.value === value ? (
                  <Check
                    aria-hidden="true"
                    size={14}
                    strokeWidth={2}
                    className="shrink-0 text-accent"
                  />
                ) : null}
              </button>
            ));

            if (group.heading === undefined) {
              return (
                <div key="" className={GROUP}>
                  {items}
                </div>
              );
            }

            return (
              <fieldset key={group.heading} className={GROUP}>
                <legend className={HEADING}>{group.heading}</legend>
                {items}
              </fieldset>
            );
          })}
        </Listbox>
      </Popup>
    </>
  );
}
