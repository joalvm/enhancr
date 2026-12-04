import type { PointerEvent } from 'react';

/** A stretch of the timeline, as shares of it from 0 to 1. */
type SeekRange = {
  from: number;
  to: number;
};

type SeekProps = {
  /** From 0 to 1; how far into the video the playhead is. */
  progress: number;
  /** The stretch a preview covers, marked on the track; null when there is none. */
  marked: SeekRange | null;
  label: string;
  onSeek: (progress: number) => void;
};

function clamp(share: number): number {
  return Math.max(0, Math.min(1, share));
}

/**
 * The playhead's track: the part already played, the stretch a preview
 * covers, and the handle. The range input over it gives the drag and the
 * keyboard stepping.
 */
export function Seek({ progress, marked, label, onSeek }: SeekProps) {
  return (
    <div data-part="seek" className="relative mx-1.5 flex h-5 min-w-0 flex-1 items-center">
      <span
        aria-hidden="true"
        // style-policy: how far the video has played is runtime geometry, resolved in CSS
        style={{ '--fill': clamp(progress) } as Record<string, number>}
        className="track-fill pointer-events-none absolute inset-x-0 h-1 rounded-full"
      />
      {marked === null ? null : (
        <span
          aria-hidden="true"
          data-part="seek-range"
          // style-policy: where the preview sits on the timeline is runtime geometry
          style={
            { '--from': clamp(marked.from), '--to': clamp(marked.to) } as Record<string, number>
          }
          className="seek-range pointer-events-none absolute h-3 min-w-1 rounded-xs border border-accent-solid bg-accent-subtle"
        />
      )}
      <input
        type="range"
        min={0}
        max={1000}
        step={1}
        aria-label={label}
        title={label}
        value={Math.round(clamp(progress) * 1000)}
        onChange={(event) => onSeek(Number(event.target.value) / 1000)}
        onPointerDown={(event: PointerEvent<HTMLInputElement>) =>
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        className="range-input relative h-5 w-full"
      />
    </div>
  );
}
