import type { PointerEvent } from 'react';

type SeekProps = {
  /** From 0 to 1; how far into the video the playhead is. */
  progress: number;
  label: string;
  onSeek: (progress: number) => void;
};

/**
 * The playhead's track. A gauge underneath shows how far the video has come;
 * the invisible range over it gives the thumb and the drag, with keyboard
 * stepping for free.
 */
export function Seek({ progress, label, onSeek }: SeekProps) {
  return (
    <div data-part="seek" className="relative h-4 flex-1">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2"
      >
        <progress max={1} value={progress} className="seek-track meter h-0.5 w-full text-accent" />
      </div>
      <input
        type="range"
        min={0}
        max={1000}
        step={1}
        aria-label={label}
        title={label}
        value={Math.round(progress * 1000)}
        onChange={(event) => onSeek(Number(event.target.value) / 1000)}
        onPointerDown={(event: PointerEvent<HTMLInputElement>) =>
          event.currentTarget.setPointerCapture(event.pointerId)
        }
        className="seek-input absolute inset-x-0 top-0 h-4 w-full"
      />
    </div>
  );
}
