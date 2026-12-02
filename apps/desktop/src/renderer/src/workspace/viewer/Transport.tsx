import { OpenVideoButton } from './OpenVideoButton';
import { TransportButtons } from './TransportButtons';
import { TransportReadout } from './TransportReadout';
import { TransportSeek } from './TransportSeek';

/** Everything that moves the video, in one strip under the stage — never on top of the picture. */
export function Transport() {
  return (
    <div data-part="transport" className="hairline-t flex h-11 shrink-0 items-center gap-3 px-3">
      <OpenVideoButton />
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-hairline-strong" />
      <TransportButtons />
      <TransportSeek />
      <TransportReadout />
    </div>
  );
}
