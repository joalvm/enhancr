import { ChevronsLeftRight } from 'lucide-react';
import type { PropsWithChildren } from 'react';

type CompareProps = PropsWithChildren<{
  /** Where the cut is, from 0 (all result) to 1 (all original). */
  split: number;
  /** Whether the cut can be seen and dragged; without it the layers show as they are. */
  cutting: boolean;
  label: string;
  onSplit: (split: number) => void;
}>;

/**
 * Two pictures in one frame, cut where the handle is: what is under
 * `CompareOriginal` shows left of the cut, the rest shows right of it. The
 * layers stay mounted whether or not the cut shows, so a playing video is
 * never restarted by switching views.
 */
export function Compare({ split, cutting, label, onSplit, children }: CompareProps) {
  return (
    <div
      data-part="compare"
      // style-policy: where the cut is is runtime geometry, resolved in CSS
      style={{ '--split': split } as Record<string, number>}
      className="absolute inset-0"
    >
      {children}
      {cutting ? (
        <>
          <span
            aria-hidden="true"
            className="compare-line pointer-events-none absolute inset-y-0 -ml-px w-0.5 bg-handle"
          />
          <span
            aria-hidden="true"
            className="compare-line pointer-events-none absolute top-1/2 -mt-3.75 -ml-3.75 flex size-7.5 items-center justify-center rounded-full bg-handle text-handle-foreground shadow-thumb"
          >
            <ChevronsLeftRight size={16} strokeWidth={2} />
          </span>
          <input
            type="range"
            min={0}
            max={1000}
            step={5}
            aria-label={label}
            title={label}
            value={Math.round(split * 1000)}
            onChange={(event) => onSplit(Number(event.target.value) / 1000)}
            className="compare-input absolute inset-0 h-full w-full"
          />
        </>
      ) : null}
    </div>
  );
}
