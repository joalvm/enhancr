import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const thumbnailVariants = cva('relative shrink-0 overflow-hidden bg-stage', {
  variants: {
    size: {
      xs: 'h-6 w-10 rounded-xs',
      sm: 'h-9 w-16 rounded-xs',
      md: 'h-13.5 w-24 rounded-sm',
      fill: 'aspect-video w-full rounded-btn',
    },
  },
  defaultVariants: {
    size: 'sm',
  },
});

type ThumbnailProps = VariantProps<typeof thumbnailVariants> & {
  /** The video a frame is taken from; null draws an empty frame. */
  src: string | null;
  /** Second of the video the frame is taken at. */
  at: number;
};

/** One still frame of a video, small: enough to tell one video from another at a glance. */
export function Thumbnail({ src, at, size }: ThumbnailProps) {
  return (
    <span data-part="thumbnail" aria-hidden="true" className={cn(thumbnailVariants({ size }))}>
      {src === null ? null : (
        <video
          src={`${src}#t=${String(at)}`}
          preload="auto"
          muted
          playsInline
          disablePictureInPicture
          tabIndex={-1}
          className="pointer-events-none h-full w-full object-cover"
        />
      )}
    </span>
  );
}
