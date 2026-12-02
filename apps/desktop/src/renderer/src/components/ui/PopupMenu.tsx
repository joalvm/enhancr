import type { PopupListProps } from './Popup';

/** The entries one action is run from, named as a menu. */
export function PopupMenu({ label, ref, onKeyDown, children }: PopupListProps) {
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-0.5 p-1"
    >
      {children}
    </div>
  );
}
