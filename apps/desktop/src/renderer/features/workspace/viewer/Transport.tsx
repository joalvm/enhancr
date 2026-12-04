import { FullscreenButton } from './FullscreenButton';
import { TransportButtons } from './TransportButtons';
import { TransportFrames } from './TransportFrames';
import { TransportSeek } from './TransportSeek';
import { TransportTime } from './TransportTime';

/** Everything that moves the video, in one strip under the stage — never on top of the picture. */
export function Transport() {
  return (
    <div
      data-part="transport"
      className="hairline-t flex h-transport shrink-0 items-center gap-3 bg-toolbar px-3"
    >
      <TransportButtons />
      <TransportTime />
      <TransportSeek />
      <TransportFrames />
      <FullscreenButton />
    </div>
  );
}
