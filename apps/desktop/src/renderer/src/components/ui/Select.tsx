import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { cn } from './cn';
import { usePopup } from './hooks/use-popup';
import { Listbox } from './Listbox';
import { groupsOf, type SelectEntry, type SelectOption } from './lib/select-groups';
import { Popup, type PopupEnter } from './Popup';

type SelectProps = {
  /** Names the choice for assistive technology. */
  label: string;
  options: readonly SelectEntry[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

const TRIGGER =
  'popup-anchor flex h-control w-full min-w-0 items-center gap-2 rounded-sm border border-control bg-well pl-2.5 pr-2 text-left text-sm text-primary transition-colors duration-100 hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-40';

const OPTION =
  'flex min-h-control w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1 text-left text-sm text-primary transition-colors duration-100 hover:bg-surface-active focus-visible:bg-surface-active aria-selected:font-emphasis';

const GROUP = 'flex flex-col gap-0.5';

const HEADING = 'mx-2 mt-1 border-t border-hairline pt-2 pb-1 text-xs font-emphasis text-secondary';

/** What the list is doing: closed, or open with the entry focus goes to first. */
type ListState = 'closed' | PopupEnter;

function isOption(entry: SelectEntry): entry is SelectOption {
  return 'value' in entry;
}

/** One choice out of a few, as a closed list that opens on demand over everything else. */
export function Select({ label, options, value, onChange, disabled }: SelectProps) {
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
        className={TRIGGER}
      >
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate">{chosen?.label ?? value}</span>
          {chosen?.tag === undefined ? null : (
            <span className="shrink-0 text-xs text-muted">{chosen.tag}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={14}
          strokeWidth={1.5}
          className={cn(
            'shrink-0 text-muted transition-transform duration-100',
            open && 'rotate-180',
          )}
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
