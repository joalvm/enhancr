import { useEffect } from 'react';
import { handoffStore } from '../../../shell/handoff-store';
import { workspaceStore } from '../workspace-store';

/** Takes a recipe the queue sent back into the editor, once. */
export function useHandoff(): void {
  useEffect(() => {
    const take = () => {
      const recipe = handoffStore.getState().recipe;

      if (recipe !== null) {
        handoffStore.getState().clear();
        void workspaceStore.getState().load(recipe);
      }
    };

    // Owns the subscription for as long as the editor is on screen; one sent before it mounted is taken now.
    take();
    return handoffStore.subscribe(take);
  }, []);
}
