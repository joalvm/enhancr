import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

/** How big the picture is drawn: fitted to the stage, or at one or two screen pixels per video pixel. */
export type PictureZoom = 'fit' | '1' | '2';

type PictureProps = PropsWithChildren<{
  /** Width over height of the video; 16:9 until it is known. */
  ratio: number | null;
  /** The video's own width in pixels, for the zooms that are not "fit". */
  width: number | null;
  zoom: PictureZoom;
}>;

/**
 * The stage the picture sits on: the picture drawn at the video's own shape,
 * centered on black, so whatever is laid over it lands on the picture.
 */
export function Picture({ ratio, width, zoom, children }: PictureProps) {
  const scaled = zoom !== 'fit' && width !== null;

  return (
    <div
      data-part="picture-stage"
      className={cn(
        'stage-fit flex min-h-0 min-w-0 flex-1 bg-stage',
        scaled ? 'overflow-auto' : 'items-center justify-center overflow-hidden',
      )}
    >
      <div
        data-part="picture"
        // style-policy: the video's shape and the zoom are runtime geometry, resolved in CSS
        style={
          {
            '--ratio': ratio ?? 16 / 9,
            '--native-width': width ?? 0,
            '--zoom': Number(zoom === 'fit' ? 1 : zoom),
          } as Record<string, number>
        }
        className={cn('relative m-auto overflow-hidden', scaled ? 'picture-scaled' : 'picture-fit')}
      >
        {children}
      </div>
    </div>
  );
}
