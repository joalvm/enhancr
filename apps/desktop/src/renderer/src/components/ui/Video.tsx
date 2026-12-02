import type { RefCallback } from 'react';

type VideoProps = {
  /** What to show; `null` leaves the element empty. */
  src: string | null;
  /** Takes the element while it is on screen and lets go when it leaves. */
  attach: RefCallback<HTMLVideoElement>;
};

/** The picture itself, with no controls of its own: the transport drives it. */
export function Video({ src, attach }: VideoProps) {
  return (
    // biome-ignore lint/a11y/useMediaCaption: a preview of the user's own video; it has no captions of its own to offer
    <video
      data-part="video"
      ref={attach}
      src={src === null ? undefined : src}
      preload="metadata"
      playsInline
      disablePictureInPicture
      className="h-full w-full object-contain"
    />
  );
}
