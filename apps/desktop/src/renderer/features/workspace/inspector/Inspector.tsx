import { InspectorBody } from './body/InspectorBody';
import { InspectorFooter } from './footer/InspectorFooter';
import { InspectorHeader } from './header/InspectorHeader';

/**
 * What will be done to the video on the stage: the video going in, the
 * enhancements in order, and the file that comes out. The enhancements scroll;
 * the output and the way to start never leave the screen.
 */
export function Inspector() {
  return (
    <aside
      data-part="inspector"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface hairline-l"
    >
      <InspectorHeader />
      <InspectorBody />
      <InspectorFooter />
    </aside>
  );
}
