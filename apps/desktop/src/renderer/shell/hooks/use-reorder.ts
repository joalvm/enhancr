import { type DragEvent, useCallback, useEffect, useState } from 'react';

/** Where a dragged item would land, relative to the item under the pointer. */
type Target = { id: string; side: 'before' | 'after' };

/** What a draggable item of the list takes. */
export type DragProps = {
  draggable: boolean;
  'data-drop': 'before' | 'after' | undefined;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
};

type Options = {
  ids: readonly string[];
  onReorder: (ids: string[]) => void;
  /** Which items may be picked up at all. */
  movable: (id: string) => boolean;
  /** When set, an item can be dragged only once its handle was pressed. */
  byHandle: boolean;
};

/** Which half of the item the pointer is over. */
function sideOf(event: DragEvent<HTMLElement>): Target['side'] {
  const box = event.currentTarget.getBoundingClientRect();

  return event.clientY < box.top + box.height / 2 ? 'before' : 'after';
}

function moved(ids: readonly string[], from: string, target: Target): string[] {
  const rest = ids.filter((id) => id !== from);
  const at = rest.indexOf(target.id) + (target.side === 'after' ? 1 : 0);

  return [...rest.slice(0, at), from, ...rest.slice(at)];
}

/**
 * Reordering a list by dragging its items. Drop marks say where the item
 * would land; letting go anywhere else leaves the order as it was.
 */
export function useReorder({ ids, onReorder, movable, byHandle }: Options): {
  grab: (id: string) => void;
  props: (id: string) => DragProps;
} {
  const [held, setHeld] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);

  // Owns the handle's press for as long as the list is on screen: letting go without dragging drops it.
  useEffect(() => {
    const release = () => setHeld(null);
    window.addEventListener('pointerup', release);

    return () => window.removeEventListener('pointerup', release);
  }, []);

  const end = useCallback(() => {
    setHeld(null);
    setDragging(null);
    setTarget(null);
  }, []);

  const props = (id: string): DragProps => ({
    draggable: movable(id) && (!byHandle || held === id),
    'data-drop': target?.id === id && dragging !== id ? target.side : undefined,
    onDragStart: (event) => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
      setDragging(id);
    },
    onDragOver: (event) => {
      if (dragging === null || !movable(id)) {
        return;
      }

      event.preventDefault();
      const side = sideOf(event);

      if (target?.id !== id || target.side !== side) {
        setTarget({ id, side });
      }
    },
    onDrop: (event) => {
      event.preventDefault();

      if (dragging !== null && target !== null && dragging !== target.id) {
        onReorder(moved(ids, dragging, target));
      }

      end();
    },
    onDragEnd: end,
  });

  return { grab: setHeld, props };
}
