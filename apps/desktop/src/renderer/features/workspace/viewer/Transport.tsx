import { TransportButtons } from './TransportButtons';
import { TransportReadout } from './TransportReadout';
import { TransportSeek } from './TransportSeek';

/** Everything that moves the video, in one strip under the stage — never on top of the picture. */
export function Transport() {
  return (
    <div data-part="transport" className="hairline-t flex h-13 shrink-0 items-center gap-3 px-3.5">
      <TransportButtons />
      <TransportSeek />
      <TransportReadout />
    </div>
  );
}
