import type { PopupListProps } from './Popup';

/** The entries one option is chosen from, named as a list box. */
export function Listbox({ label, ref, onKeyDown, children }: PopupListProps) {
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-0.5 p-1"
    >
      {children}
    </div>
  );
}
