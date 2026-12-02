import { msg } from '../app/messages';
import { Dialog } from '../components/ui/Dialog';
import { overlayStore } from '../shell/overlay-store';
import { ModelsHeader } from './ModelsHeader';
import { ModelsList } from './ModelsList';

/** Every model the backend can use, and whether its engine is compiled for this GPU. */
export function ModelsDialog() {
  return (
    <Dialog
      title={msg.models.title}
      closeLabel={msg.models.close}
      onClose={() => overlayStore.getState().hide()}
    >
      <ModelsHeader />
      <ModelsList />
    </Dialog>
  );
}
