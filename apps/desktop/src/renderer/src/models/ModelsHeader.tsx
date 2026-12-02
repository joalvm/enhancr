import { msg } from '../app/messages';
import { send } from '../bridge/bridge';
import { Button } from '../components/ui/Button';

/** How to add a model, and the way to the folder they live in. */
export function ModelsHeader() {
  return (
    <div data-part="models-header" className="flex items-start justify-between gap-4">
      <p className="min-w-0 text-sm text-secondary">{msg.models.hint}</p>
      <Button onClick={() => send({ type: 'shell:openFolder', folder: 'models' })}>
        {msg.models.openFolder}
      </Button>
    </div>
  );
}
