import { X } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { useEffect, useRef } from 'react';
import { IconButton } from './IconButton';

type DialogProps = PropsWithChildren<{
  title: string;
  /** The name of the close control, in the interface's language. */
  closeLabel: string;
  onClose: () => void;
}>;

/**
 * A modal sheet over a scrim: one task at a time, on a surface of its own above
 * everything. It takes focus when it opens, gives it back on close, and Escape
 * and the scrim dismiss it.
 */
export function Dialog({ title, closeLabel, onClose, children }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Owns the dialog's whole life: focus moves in on open and back on close.
    const before = document.activeElement;
    panel.current?.focus();

    return () => {
      if (before instanceof HTMLElement) {
        before.focus();
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      data-part="dialog-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-8"
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-part="dialog"
        className="flex max-h-full w-full max-w-2xl flex-col rounded-lg border border-hairline-strong bg-modal shadow-modal"
      >
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-hairline px-5">
          <h2 className="text-lg font-heading text-primary">{title}</h2>
          <IconButton label={closeLabel} onClick={onClose}>
            <X size={14} strokeWidth={1.5} />
          </IconButton>
        </header>
        <div data-part="dialog-body" className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
      </div>
    </div>
  );
}
