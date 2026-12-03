import { useEffect, useRef, useState } from 'react';
import { droppedFilePath } from '../../../bridge/bridge';

/**
 * Makes the whole window a target for a dropped video and says whether one is
 * over it. Without this, a file dropped on the window would navigate to itself.
 */
export function useVideoDrop(onDrop: (path: string) => void): boolean {
  const [over, setOver] = useState(false);
  // Dragging between two elements leaves one and enters the other: only a count tells "still inside".
  const depth = useRef(0);

  useEffect(() => {
    const carriesFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const reset = () => {
      depth.current = 0;
      setOver(false);
    };
    const onEnter = (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();
      depth.current += 1;
      setOver(true);
    };
    const onOver = (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();

      if (event.dataTransfer !== null) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };
    const onLeave = (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }

      depth.current = Math.max(0, depth.current - 1);

      if (depth.current === 0) {
        setOver(false);
      }
    };
    const onDropEvent = (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();
      reset();

      const file = event.dataTransfer?.files[0];

      if (file !== undefined) {
        const path = droppedFilePath(file);

        if (path !== undefined) {
          onDrop(path);
        }
      }
    };

    // Owns the window's drag life for as long as the workspace is on screen.
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDropEvent);

    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDropEvent);
    };
  }, [onDrop]);

  return over;
}
